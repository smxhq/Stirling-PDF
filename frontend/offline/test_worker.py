import base64
from io import BytesIO
import socket
import subprocess
import unittest
from zipfile import ZipFile

from PIL import Image, ImageDraw, ImageFont
import pikepdf
from reportlab.pdfgen.canvas import Canvas

from launch import isolate
from worker import process


def document():
    buf = BytesIO()
    canvas = Canvas(buf)
    for label in ("FIRST", "SECOND", "THIRD"):
        canvas.drawString(90, 650, label)
        canvas.showPage()
    canvas.save()
    return buf.getvalue()


def call(op, *files, **opts):
    req = {"path": "/api/v1/" + op, "fields": list(opts.items()),
           "files": [base64.b64encode(data).decode() for data in files]}
    return base64.b64decode(process(req)["bytes"])


def read(data):
    return subprocess.check_output(["pdftotext", "-", "-"], input=data).decode().strip()


class Offline(unittest.TestCase):
    def test_isolated(self):
        for domain in (socket.AF_INET, socket.AF_INET6):
            with self.assertRaises(PermissionError):
                socket.socket(domain)

    def test_denied(self):
        for path in ("https://example.org", "//192.168.1.2/", "http://[::1]", "/api/v1/oauth",
                     "/api/v1/proprietary/signatures", "/api/v1/updates", "/api/v1/convert/url/pdf"):
            with self.assertRaises(ValueError):
                process({"path": path})
        config = process({"path": "/api/v1/config/app-config"})["data"]
        for flag in ("enableLogin", "enableFeedback", "enablePosthog", "enableScarf", "enableAnalytics"):
            self.assertFalse(config[flag])

    def test_pages(self):
        data = document()
        merged = call("general/merge-pdfs", data, data)
        with pikepdf.open(BytesIO(merged)) as doc:
            self.assertEqual(len(doc.pages), 6)
        parts = ZipFile(BytesIO(call("general/split-pages", data, pageNumbers="1,2")))
        self.assertEqual([read(parts.read(p)) for p in parts.namelist()], ["FIRST","SECOND","THIRD"])
        ordered = read(call("general/rearrange-pages", data, pageNumbers="3,1"))
        self.assertEqual(ordered.split(), ["THIRD","FIRST"])
        self.assertEqual(read(call("general/remove-pages", data, pageNumbers="2-3")), "FIRST")
        with self.assertRaises(ValueError):
            call("general/remove-pages", data, pageNumbers="0")
        with pikepdf.open(BytesIO(call("general/rotate-pdf", data, angle="90"))) as doc:
            self.assertEqual([p.Rotate for p in doc.pages], [90]*3)

    def test_crop(self):
        cropped = call("general/crop", document(), x="10", y="12", width="300", height="400", pageNumbers="2")
        with pikepdf.open(BytesIO(cropped)) as doc:
            self.assertEqual(list(doc.pages[1].cropbox), [10,12,310,412])
            self.assertNotEqual(list(doc.pages[0].cropbox), [10,12,310,412])

    def test_security(self):
        data = call("security/add-password", document(), password="test", ownerPassword="owner")
        with self.assertRaises(pikepdf.PasswordError):
            pikepdf.open(BytesIO(data))
        with self.assertRaises(ValueError):
            call("security/remove-password", data, password="test")
        self.assertIn("SECOND", read(call("security/remove-password", data, ownerPassword="owner")))

    def test_watermark(self):
        self.assertIn("OFFLINE", read(call("security/add-watermark", document(),
                                            watermarkText="OFFLINE", rotation="0")))

    def test_convert(self):
        data = document()
        self.assertEqual(call("convert/pdf/text", data).decode().split(), ["FIRST","SECOND","THIRD"])
        pages = ZipFile(BytesIO(call("convert/pdf/img", data, imageFormat="png", dpi="72")))
        self.assertEqual(len(pages.namelist()), 3)
        image = pages.read(pages.namelist()[0])
        Image.open(BytesIO(image)).verify()
        pdf = call("convert/img/pdf", image)
        images = ZipFile(BytesIO(call("misc/extract-images", pdf)))
        self.assertEqual(len(images.namelist()), 1)

    def test_compress(self):
        data = document()
        self.assertEqual(read(call("misc/compress-pdf", data)).split(), read(data).split())

    def test_ocr(self):
        img = Image.new("RGB",(1200,400),"white")
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 72)
        ImageDraw.Draw(img).text((50,120),"OFFLINE DOCUMENT",font=font,fill="black")
        buf = BytesIO()
        img.save(buf,format="PDF",resolution=150)
        with self.assertRaisesRegex(ValueError, "Install"):
            call("misc/ocr-pdf", buf.getvalue(), languages="missing")
        data = call("misc/ocr-pdf", buf.getvalue(), languages="eng")
        self.assertIn("OFFLINE",read(data))


if __name__ == "__main__":
    isolate()
    unittest.main(verbosity=2)
