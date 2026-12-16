using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Stirling Offline")]
[assembly: AssemblyVersion("3.6.1.0")]

internal static class Launcher
{
    const string Title = "Stirling Offline";
    static readonly string Root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "StirlingOffline");
    static readonly string Target = Path.Combine(Root, "StirlingOffline.exe");
    static readonly string Shortcut = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), Title + ".lnk");
    static readonly Dictionary<string, byte[]> Assets = new Dictionary<string, byte[]>(StringComparer.Ordinal);
    static string host;

    static string Edge()
    {
        foreach (string folder in new [] { "ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA" })
        {
            string root = Environment.GetEnvironmentVariable(folder);
            if (String.IsNullOrEmpty(root)) continue;
            string path = Path.Combine(root, @"Microsoft\Edge\Application\msedge.exe");
            if (File.Exists(path)) return path;
        }
        throw new FileNotFoundException("Microsoft Edge must already be installed on this computer.");
    }

    static void Install()
    {
        Edge();
        if (MessageBox.Show("Install Stirling Offline 3.6.1 for this user?\n\n" + Root +
            "\n\nThis replaces any previous installation here. Use on a disconnected PC. Windows network isolation has not been verified.",
            Title, MessageBoxButtons.OKCancel) != DialogResult.OK) return;
        Directory.CreateDirectory(Root);
        File.Copy(Application.ExecutablePath, Target, true);
        using (Stream script = Assembly.GetExecutingAssembly().GetManifestResourceStream("Uninstall.cmd"))
        using (FileStream file = File.Create(Path.Combine(Root, "Uninstall.cmd"))) script.CopyTo(file);
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell", true));
        dynamic link = shell.CreateShortcut(Shortcut);
        link.TargetPath = Target;
        link.WorkingDirectory = Root;
        link.IconLocation = Target + ",0";
        link.Save();
        MessageBox.Show("Installed. Open Stirling Offline from Start.\n\nTo remove it, close the window and run Uninstall.cmd in\n" + Root, Title);
    }

    // Paths in a request only address embedded, read-only UI assets.
    static void LoadAssets()
    {
        using (Stream source = Assembly.GetExecutingAssembly().GetManifestResourceStream("Site.zip"))
        using (ZipArchive zip = new ZipArchive(source, ZipArchiveMode.Read))
        {
            foreach (ZipArchiveEntry entry in zip.Entries)
            using (Stream stream = entry.Open())
            using (MemoryStream data = new MemoryStream())
            {
                stream.CopyTo(data);
                Assets.Add("/" + entry.FullName, data.ToArray());
            }
        }
        if (!Assets.ContainsKey("/index.html") || !Assets.ContainsKey("/LICENSE.txt") ||
            !Assets.ContainsKey("/fonts/NotoSans-Regular.ttf") || !Assets.ContainsKey("/locales/en-US/translation.toml"))
            throw new InvalidDataException("Incomplete Stirling Offline package.");
    }

    static string Mime(string name)
    {
        switch (Path.GetExtension(name))
        {
            case ".html": return "text/html; charset=utf-8";
            case ".js": case ".mjs": return "text/javascript";
            case ".css": return "text/css";
            case ".wasm": return "application/wasm";
            case ".json": return "application/json";
            case ".svg": return "image/svg+xml";
            case ".png": return "image/png";
            case ".ico": return "image/x-icon";
            case ".ttf": return "font/ttf";
            case ".woff": return "font/woff";
            case ".woff2": return "font/woff2";
            case ".pdf": return "application/pdf";
            case ".toml": case ".txt": return "text/plain; charset=utf-8";
            default: return "application/octet-stream";
        }
    }

    const string Policy = "default-src 'none'; connect-src 'self' blob: data:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; worker-src 'self' blob:; frame-src 'self' blob:; media-src blob:; manifest-src 'self'; object-src 'none'; form-action 'none'; base-uri 'self'; frame-ancestors 'none'";

    static void Serve(object state)
    {
        using (TcpClient client = (TcpClient)state)
        try
        {
            client.ReceiveTimeout = client.SendTimeout = 10000;
            using (Stream stream = new BufferedStream(client.GetStream()))
            {
                StringBuilder header = new StringBuilder();
                int end = 0;
                const string delimiter = "\r\n\r\n";
                while (end < delimiter.Length)
                {
                    int c = stream.ReadByte();
                    if (c < 0 || header.Length >= 16384) return;
                    header.Append((char)c);
                    end = c == delimiter[end] ? end + 1 : 0;
                }
                string[] lines = header.ToString().Split(new [] { "\r\n" }, StringSplitOptions.RemoveEmptyEntries);
                if (lines.Length < 2) return;
                string[] request = lines[0].Split(' ');
                if (request.Length != 3 || request[0] != "GET" || !request[1].StartsWith("/", StringComparison.Ordinal)) return;
                int hosts = 0;
                bool navigation = false;
                foreach (string line in lines)
                {
                    if (line.StartsWith("Host:", StringComparison.OrdinalIgnoreCase))
                    {
                        if (line.Substring(5).Trim() != host) return;
                        hosts++;
                    }
                    if (line.Equals("Sec-Fetch-Mode: navigate", StringComparison.OrdinalIgnoreCase)) navigation = true;
                }
                if (hosts != 1) return;
                string path = Uri.UnescapeDataString(request[1].Split('?')[0]);
                if (path == "/" || (navigation && !Assets.ContainsKey(path) && !path.StartsWith("/api/"))) path = "/index.html";
                byte[] body;
                bool found = Assets.TryGetValue(path, out body);
                if (!found) body = new byte[0];
                string headers = "HTTP/1.1 " + (found ? "200 OK" : "404 Not Found") +
                    "\r\nContent-Type: " + (found ? Mime(path) : "text/plain") +
                    "\r\nContent-Length: " + body.Length + "\r\nContent-Security-Policy: " + Policy +
                    "\r\nX-Content-Type-Options: nosniff\r\nX-DNS-Prefetch-Control: off\r\nReferrer-Policy: no-referrer" +
                    "\r\nCross-Origin-Resource-Policy: same-origin\r\nConnection: close\r\n\r\n";
                byte[] prefix = Encoding.ASCII.GetBytes(headers);
                stream.Write(prefix, 0, prefix.Length);
                stream.Write(body, 0, body.Length);
            }
        }
        catch (IOException) { }
        catch (SocketException) { }
        catch (UriFormatException) { }
    }

    static void Launch()
    {
        string edge = Edge();
        LoadAssets();
        TcpListener listener = new TcpListener(IPAddress.Loopback, 0);
        listener.ExclusiveAddressUse = true;
        listener.Start();
        try
        {
            host = listener.LocalEndpoint.ToString();
            Thread accept = new Thread(() => {
                try
                {
                    while (true) ThreadPool.QueueUserWorkItem(Serve, listener.AcceptTcpClient());
                }
                catch (SocketException) { }
                catch (ObjectDisposedException) { }
                catch (InvalidOperationException) { }
            });
            accept.IsBackground = true;
            accept.Start();
            string args = "--app=http://" + host + "/ --user-data-dir=\"" + Path.Combine(Root, "Profile") +
                "\" --inprivate --no-first-run --no-default-browser-check --disable-background-mode" +
                " --disable-background-networking --disable-sync --disable-extensions --disable-component-update" +
                " --disable-default-apps --no-proxy-server --disable-domain-reliability --disable-breakpad" +
                " --host-resolver-rules=\"MAP * ~NOTFOUND, EXCLUDE 127.0.0.1\" --disable-features=MediaRouter,OptimizationHints,Translate";
            using (Process browser = Process.Start(new ProcessStartInfo(edge, args) { UseShellExecute = false }))
                browser.WaitForExit();
        }
        finally { listener.Stop(); }
    }

    [STAThread]
    static int Main(string[] args)
    {
        try
        {
            bool owned;
            using (Mutex instance = new Mutex(true, @"Local\StirlingOffline-3.6.1", out owned))
            {
                if (!owned) throw new InvalidOperationException("Close the running Stirling Offline window first.");
                if (args.Length == 1 && args[0] == "--check") LoadAssets();
                else if (args.Length == 1 && args[0] == "--remove-shortcut") File.Delete(Shortcut);
                else if (!Application.ExecutablePath.Equals(Target, StringComparison.OrdinalIgnoreCase)) Install();
                else Launch();
            }
            return 0;
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
