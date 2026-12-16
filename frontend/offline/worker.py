"""One local command per process. Only bytes cross the IPC boundary."""
import base64
from io import BytesIO
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.parse import parse_qs
from zipfile import ZipFile, ZIP_DEFLATED

import pikepdf as pdf
from PIL import Image, ImageOps
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

TESSDATA = Path(__file__).resolve().parent / "tessdata"
if not TESSDATA.is_dir():
    TESSDATA = Path("/usr/share/tesseract-ocr/5/tessdata")
OPERATIONS = {
    "general/crop", "general/merge-pdfs", "general/rotate-pdf", "general/remove-pages",
    "general/rearrange-pages", "general/split-pages", "general/split-by-size-or-count",
    "security/add-password", "security/remove-password", "security/add-watermark",
    "misc/flatten", "misc/repair", "misc/compress-pdf", "misc/extract-images",
    "misc/ocr-pdf", "convert/img/pdf", "convert/pdf/img", "convert/pdf/text",
}
ENABLED = {op.split("/")[-1] for op in OPERATIONS} | {
    "text-editor-pdf", "view-pdf", "multi-tool", "compare", "automate", "sign",
    "add-image", "form-fill", "remove-annotations", "adjust-contrast",
    "auto-redact", "img-to-pdf", "pdf-to-img", "pdf-to-text",
}


def languages():
    return sorted(p.stem for p in TESSDATA.glob("*.traineddata") if p.stem != "osd")


def result(data, name="output.pdf", mime="application/pdf"):
    return {"bytes": base64.b64encode(data).decode(), "mime": mime, "name": name}


def archive(entries):
    buf = BytesIO()
    with ZipFile(buf, "w", ZIP_DEFLATED) as z:
        for name, data in entries:
            z.writestr(name, data)
        if not z.namelist():
            raise ValueError("No output files")
    return result(buf.getvalue(), "results.zip", "application/zip")


def save(doc, **kwargs):
    if not doc.pages:
        raise ValueError("No pages selected")
    stream = BytesIO()
    doc.save(stream, **kwargs)
    return stream.getvalue()


def selection(spec, n):
    if spec == "all":
        return list(range(n))
    indexes = []
    for part in spec.replace(" ", "").split(","):
        first, _, last = part.partition("-")
        start, end = int(first), int(last or first)
        if not (1 <= start <= n and 1 <= end <= n):
            raise ValueError("Page outside document")
        step = 1 if start <= end else -1
        indexes.extend(range(start - 1, end - 1 + step, step))
    return indexes


def subset(doc, indexes):
    out = pdf.new()
    out.pages.extend(doc.pages[i] for i in indexes)
    return save(out)


def split(doc, op, options):
    n = len(doc.pages)
    if op == "general/split-pages":
        cuts = selection(options["pageNumbers"], n)
        bounds = sorted({0, n, *(i + 1 for i in cuts)})
    else:
        kind, value = int(options["splitType"]), int(options["splitValue"])
        if value <= 0:
            raise ValueError("Invalid split size")
        if kind == 0:
            raise ValueError("Size-based splitting is unavailable offline")
        if kind == 1:
            bounds = [*range(0, n, value), n]
        elif kind == 2 and value <= n:
            bounds = [math.ceil(n * i / value) for i in range(value + 1)]
        else:
            raise ValueError("Invalid number of documents")
    if len(bounds) < 3:
        raise ValueError("No split point before the final page")
    return archive((f"part-{i+1:04}.pdf", subset(doc, range(a, b)))
                   for i, (a, b) in enumerate(zip(bounds, bounds[1:])))


def watermark(doc, opts):
    if opts.get("watermarkType", "text") != "text" or opts.get("convertPDFToImage") == "true":
        raise ValueError("Offline watermark supports text overlays only")
    text = opts["watermarkText"]
    size = max(1, float(opts.get("fontSize", 30)))
    font = Path(__file__).parent.parent / "dist-offline/fonts/NotoSans-Regular.ttf"
    pdfmetrics.registerFont(TTFont("Noto", str(font)))
    for page in doc.pages:
        x, y, right, top = map(float, page.mediabox)
        w, h = right - x, top - y
        buf = BytesIO()
        c = canvas.Canvas(buf, pagesize=(w, h))
        c.setFont("Noto", size)
        c.setFillColor(HexColor(opts.get("customColor") or "#808080"))
        c.setFillAlpha(float(opts.get("opacity", .5)))
        c.translate(w/2, h/2)
        c.rotate(float(opts.get("rotation", 45)))
        dx = max(10, int(c.stringWidth(text) + float(opts.get("widthSpacer", 40))))
        dy = max(10, int(size + float(opts.get("heightSpacer", 40))))
        radius = math.ceil(math.hypot(w, h)/2)
        if radius > 5000:
            raise ValueError("Page too large for watermark")
        for i in range(-radius//dx, radius//dx+1):
            for j in range(-radius//dy, radius//dy+1):
                c.drawCentredString(i*dx, j*dy, text)
        c.save()
        with pdf.open(buf) as overlay:
            page.add_overlay(overlay.pages[0])


def run(directory, *args):
    subprocess.run(args, cwd=directory, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                   stderr=subprocess.PIPE, check=True, timeout=240,
                   env={"PATH": "/usr/bin:/bin", "HOME": str(directory),
                        "LANG": "C.UTF-8", "TESSDATA_PREFIX": str(TESSDATA)})


def convert(op, files, opts, fields, folder):
    src, dst = folder / "in.pdf", folder / "out.pdf"
    if op == "convert/img/pdf":
        images = []
        color = {"grayscale": "L", "blackwhite": "1"}.get(opts.get("colorType"), "RGB")
        for data in files:
            image = Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP", "BMP", "TIFF", "GIF"])
            if opts.get("autoRotate") == "true":
                image = ImageOps.exif_transpose(image)
            image = image.convert(color)
            fit = opts.get("fitOption")
            if fit in ("fillPage", "fitDocumentToPage"):
                if fit == "fitDocumentToPage":
                    image = ImageOps.pad(image, (595, 842), color="white")
                else:
                    image = ImageOps.fit(image, (595, 842))
            images.append(image)
        images[0].save(dst, save_all=True, append_images=images[1:])
        return result(dst.read_bytes())
    with pdf.open(BytesIO(files[0])) as source:
        if source.is_encrypted:
            raise ValueError("Unlock the input first")
    src.write_bytes(files[0])
    if op == "misc/ocr-pdf":
        langs = [v for k, v in fields if k == "languages"]
        if not langs or not set(langs) <= set(languages()):
            raise ValueError("Install the requested Tesseract data offline")
        mode = opts.get("ocrType", "skip-text")
        if mode not in {"skip-text", "force-ocr", "Normal"}:
            raise ValueError("Unsupported OCR mode")
        if any(opts.get(k) == "true" for k in ("rotatePages", "deskew", "clean", "cleanFinal", "removeImagesAfter")):
            raise ValueError("Requested page correction is unavailable offline")
        # OCRmyPDF probes tesseract --version, which resolves the machine hostname.
        # Call the recognition command directly and retain existing text pages.
        with pdf.open(src) as original:
            for number in range(1, len(original.pages)+1):
                page = ["-f", str(number), "-l", str(number)]
                if mode != "force-ocr":
                    run(folder, "pdftotext", *page, src, "text.txt")
                    if (folder / "text.txt").read_text().strip():
                        if mode == "Normal":
                            raise ValueError("Page already contains text")
                        continue
                run(folder, "pdftoppm", *page, "-singlefile", "-png", "-r", "300", src, "scan")
                args = [] if mode == "force-ocr" else ["-c", "textonly_pdf=1"]
                run(folder, "tesseract", "scan.png", "ocr", "-l", "+".join(langs),
                    "--dpi", "300", *args, "pdf")
                with pdf.open(folder / "ocr.pdf") as scanned:
                    if mode == "force-ocr":
                        original.pages[number-1] = scanned.pages[0]
                    else:
                        original.pages[number-1].add_overlay(scanned.pages[0])
            dst.write_bytes(save(original))
        if opts.get("sidecar") == "true":
            run(folder, "pdftotext", dst, "text.txt")
            return archive([("ocr.pdf", dst.read_bytes()), ("text.txt", (folder / "text.txt").read_bytes())])
        return result(dst.read_bytes())
    if op == "misc/compress-pdf":
        if opts.get("lineArt") == "true" or opts.get("expectedOutputSize"):
            raise ValueError("Select quality compression without line art")
        level = int(opts.get("optimizeLevel", 5))
        quality = "/screen" if level >= 7 else "/ebook" if level >= 4 else "/printer"
        gray = ["-sColorConversionStrategy=Gray"] if opts.get("grayscale") == "true" else []
        run(folder, "gs", "-dSAFER", "-dBATCH", "-dNOPAUSE", "-sDEVICE=pdfwrite",
            "-dPDFSETTINGS=" + quality, *gray, "-sOutputFile=out.pdf", src)
        with pdf.open(dst) as doc:
            return result(save(doc, linearize=opts.get("linearize") == "true",
                               object_stream_mode=pdf.ObjectStreamMode.generate))
    if op == "convert/pdf/text":
        if opts.get("outputFormat", "txt") != "txt":
            raise ValueError("Only plain text is available")
        run(folder, "pdftotext", src, "text.txt")
        return result((folder / "text.txt").read_bytes(), "text.txt", "text/plain")
    fmt = opts.get("imageFormat", opts.get("format", "png")).lower()
    if fmt not in ("png", "jpg", "jpeg", "gif", "tiff", "bmp", "webp"):
        raise ValueError("Select PNG or JPEG")
    if op == "misc/extract-images":
        run(folder, "pdfimages", "-png", src, "image")
    else:
        dpi = max(36, min(600, int(opts.get("dpi", 150))))
        run(folder, "pdftoppm", "-png", "-r", str(dpi), src, "image")
    images = sorted(folder.glob("image-*.png"), key=lambda p: int(p.stem.split("-")[1]))
    output = []
    for path in images:
        buf = BytesIO()
        with Image.open(path) as img:
            mode = {"grayscale":"L","blackwhite":"1"}.get(opts.get("colorType"), "RGB")
            img.convert(mode).save(buf, "JPEG" if fmt == "jpg" else fmt.upper())
        output.append((path.stem+"."+fmt, buf.getvalue()))
    if len(output) > 1 and opts.get("singleOrMultiple") == "single":
        frames = [Image.open(BytesIO(data)) for _, data in output]
        joined = Image.new("RGB", (max(f.width for f in frames), sum(f.height for f in frames)), "white")
        y = 0
        for frame in frames:
            joined.paste(frame, (0, y))
            y += frame.height
        buf = BytesIO()
        joined.save(buf, "JPEG" if fmt == "jpg" else fmt.upper())
        output = [("combined." + fmt, buf.getvalue())]
    if len(output) == 1 and op != "misc/extract-images":
        return result(output[0][1], output[0][0], "image/" + ("jpeg" if fmt=="jpg" else fmt))
    return archive(output)


def process(req):
    path, _, query = req["path"].partition("?")
    if not path.startswith("/api/v1/"):
        raise ValueError("Remote endpoint rejected")
    op = path[8:]
    if op == "config/app-config":
        return {"data": {"enableLogin": False, "enableAnalytics": False, "enableFeedback": False,
                         "enablePosthog": False, "enableScarf": False, "version": "3.6.1",
                         "enableMobileScanner": False, "showUpdate": False, "premiumEnabled": False}}
    if op == "config/endpoints-availability":
        return {"data": {key: {"enabled": True} for key in ENABLED}}
    if op == "config/group-enabled":
        return {"data": False}
    if op == "config/endpoint-enabled":
        return {"data": parse_qs(query).get("endpoint", [""])[0] in ENABLED}
    if op == "ui-data/ocr-pdf":
        return {"data": {"languages": languages()}}
    if op == "ui-data/editor-fonts":
        return {"data": []}
    if op == "ui-data/footer-info":
        return {"data": {"analyticsEnabled": False}}
    if op not in OPERATIONS:
        raise ValueError("Unavailable offline: " + op)
    files = [base64.b64decode(raw, validate=True) for raw in req["files"]]
    fields = req["fields"]
    opts = dict(fields)
    if not files or (len(files) > 1 and op not in ("general/merge-pdfs", "convert/img/pdf")):
        raise ValueError("Unexpected number of files")
    if op.startswith("convert/") or op in ("misc/ocr-pdf", "misc/compress-pdf", "misc/extract-images"):
        with tempfile.TemporaryDirectory() as tmp:
            return convert(op, files, opts, fields, Path(tmp))
    unlocking = op == "security/remove-password"
    password = (opts.get("ownerPassword") or opts.get("password", "")) if unlocking else ""
    with pdf.open(BytesIO(files[0]), password=password) as doc:
        if doc.is_encrypted and (not unlocking or not doc.owner_password_matched):
            raise ValueError("Provide the owner password to unlock this file first")
        pages = list(range(len(doc.pages)))
        if op == "general/merge-pdfs":
            if opts.get("removeCertSign") == "true":
                raise ValueError("Offline merge cannot strip signatures")
            if opts.get("generateToc") == "true":
                raise ValueError("Offline merge does not create a table of contents")
            for data in files[1:]:
                with pdf.open(BytesIO(data)) as other:
                    if other.is_encrypted:
                        raise ValueError("Unlock the input first")
                    doc.pages.extend(other.pages)
        elif op == "general/crop":
            if opts.get("autoCrop") == "true":
                raise ValueError("Select a manual crop area")
            x, y, w, h = (float(opts[key]) for key in ("x", "y", "width", "height"))
            for i in selection(opts.get("pageNumbers", "all"), len(pages)):
                page = doc.pages[i]
                left, bottom, right, top = map(float, page.mediabox)
                if not (0 <= x < x+w <= right-left and 0 <= y < y+h <= top-bottom):
                    raise ValueError("Crop area outside page")
                page.cropbox = [left+x, bottom+y, left+x+w, bottom+y+h]
        elif op == "general/rotate-pdf":
            angle = int(opts["angle"])
            if angle % 90:
                raise ValueError("Invalid rotation")
            for page in doc.pages:
                page.rotate(angle, relative=True)
        elif op.startswith("general/split-"):
            return split(doc, op, opts)
        elif op == "general/remove-pages":
            removed = set(selection(opts["pageNumbers"], len(pages)))
            return result(subset(doc, [i for i in pages if i not in removed]))
        elif op == "general/rearrange-pages":
            mode = opts.get("customMode")
            if mode == "ODD_EVEN_SPLIT":
                return archive((f"part-{i+1}.pdf", subset(doc, pages[i::2])) for i in (0, 1))
            if mode == "DUPLEX_SORT":
                pages = [i//2 if i%2 == 0 else len(pages)-1-i//2 for i in pages]
            elif mode == "REVERSE_ORDER":
                pages.reverse()
            elif mode in ("REMOVE_FIRST", "REMOVE_LAST", "REMOVE_FIRST_AND_LAST"):
                pages = pages[int("FIRST" in mode):len(pages)-int("LAST" in mode)]
            elif not mode:
                pages = selection(opts["pageNumbers"], len(pages))
            else:
                raise ValueError("Choose custom page order")
            return result(subset(doc, pages))
        elif op == "security/add-password":
            if not opts.get("password") and not opts.get("ownerPassword"):
                raise ValueError("Missing password")
            if opts.get("keyLength","256") not in ("128", "256"):
                raise ValueError("Select AES-128 or AES-256")

            def allowed(key):
                return opts.get("prevent"+key) != "true"
            permissions = pdf.Permissions(
                modify_assembly=allowed("Assembly"), extract=allowed("ExtractContent"),
                modify_form=allowed("FillInForm"), modify_other=allowed("Modify"),
                modify_annotation=allowed("ModifyAnnotations"), print_lowres=allowed("Printing"),
                print_highres=allowed("Printing") and allowed("PrintingFaithful"))
            return result(save(doc, encryption=pdf.Encryption(
                owner=opts.get("ownerPassword") or opts["password"], user=opts.get("password",""),
                allow=permissions, R=4 if opts.get("keyLength") == "128" else 6)))
        elif op == "security/add-watermark":
            watermark(doc, opts)
        elif op == "misc/flatten":
            doc.generate_appearance_streams()
            if opts.get("flattenOnlyForms") == "true":
                raise ValueError("Only full annotation flattening is available")
            doc.flatten_annotations()
        elif op not in ("misc/repair", "security/remove-password"):
            raise ValueError("Unsupported operation")
        return result(save(doc))


if __name__ == "__main__":
    try:
        print(json.dumps(process(json.load(sys.stdin))))
    except Exception as exc:
        print(json.dumps({"error": str(exc)}))
