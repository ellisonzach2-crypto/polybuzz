using System;
using System.Diagnostics;
using System.IO;
using System.Threading;

class Program {
    const string App = "http://localhost:3000";

    static void Main(string[] args) {
        bool openBrowser = Array.IndexOf(args, "--no-browser") < 0;
        Console.Title = "PolyBuzz - AI Character Chat";
        Console.ForegroundColor = ConsoleColor.Magenta;
        Console.WriteLine("\n  ========================================");
        Console.WriteLine("       PolyBuzz - AI Character Chat");
        Console.WriteLine("     Free Forever - No Filters - Fast");
        Console.WriteLine("  ========================================\n");
        Console.ResetColor();

        if (PortOpen(3000)) {
            Console.WriteLine("  PolyBuzz is already running. Opening it...");
            if (openBrowser) OpenApp();
            Thread.Sleep(2500);
            return;
        }

        string ollamaPath = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Programs", "Ollama", "ollama.exe");

        // PolyBuzz runs its own Ollama on port 11435 with models on D: (the uncensored
        // roleplay model "polybuzz-rp"). The regular Ollama on 11434 is left alone.
        string modelsDir = @"D:\ollama-models";
        if (File.Exists(ollamaPath)) {
            try {
                if (!PortOpen(11435)) {
                    Console.WriteLine("  Starting PolyBuzz AI...");
                    var psi = new ProcessStartInfo(ollamaPath, "serve") {
                        WindowStyle = ProcessWindowStyle.Hidden,
                        CreateNoWindow = true,
                        UseShellExecute = false
                    };
                    psi.EnvironmentVariables["OLLAMA_HOST"] = "127.0.0.1:11435";
                    psi.EnvironmentVariables["OLLAMA_KEEP_ALIVE"] = "30m";
                    if (Directory.Exists(modelsDir)) psi.EnvironmentVariables["OLLAMA_MODELS"] = modelsDir;
                    Process.Start(psi);
                    Thread.Sleep(3000);
                    Console.WriteLine("  PolyBuzz AI started (uncensored roleplay model).");
                } else {
                    Console.WriteLine("  PolyBuzz AI already running.");
                }
            } catch { Console.WriteLine("  Could not start the PC AI - the free cloud AI answers instead."); }
        } else {
            Console.WriteLine("  No PC AI found - the free cloud AI answers instead.");
        }

        string dir = AppDomain.CurrentDomain.BaseDirectory;
        if (!Directory.Exists(Path.Combine(dir, "node_modules"))) {
            Console.WriteLine("  Installing dependencies...");
            RunCmd(dir, "cmd.exe", "/c npm install");
            Console.WriteLine("  Done.");
        }

        Console.ForegroundColor = ConsoleColor.Green;
        Console.WriteLine("\n  Starting PolyBuzz...\n");
        Console.ResetColor();

        var server = new Process();
        server.StartInfo = new ProcessStartInfo("node", "server.js") {
            WorkingDirectory = dir,
            UseShellExecute = false
        };
        try { server.Start(); }
        catch { Stop("PolyBuzz needs Node.js. Install it from https://nodejs.org and start PolyBuzz again."); return; }

        // The page opens once PolyBuzz answers, not before.
        for (int i = 0; i < 120 && !server.HasExited && !PortOpen(3000); i++) Thread.Sleep(250);
        if (server.HasExited || !PortOpen(3000)) {
            try { server.Kill(); } catch { }
            Stop("PolyBuzz could not start. The reason is in the lines above.");
            return;
        }
        if (openBrowser) OpenApp();

        Console.WriteLine("\n  ========================================");
        Console.ForegroundColor = ConsoleColor.Cyan;
        Console.WriteLine("   PC:     " + App + (openBrowser ? "  (opened!)" : ""));
        Console.WriteLine("   PHONE:  https://polybuzz-6m9p.onrender.com");
        Console.ResetColor();
        Console.WriteLine("  ========================================\n");
        Console.WriteLine("   iPhone: open the PHONE link in Safari,");
        Console.WriteLine("   tap Share > Add to Home Screen.\n");
        Console.WriteLine("   Android: open it in Chrome,");
        Console.WriteLine("   tap Install or Add to Home Screen.\n");
        Console.WriteLine("   The phone app works even when this PC is off.\n");
        Console.WriteLine("  Press any key here to stop PolyBuzz on this PC.\n");

        Console.ReadKey(true);
        try { server.Kill(); } catch { }
    }

    static void OpenApp() {
        try { Process.Start(new ProcessStartInfo(App) { UseShellExecute = true }); } catch { }
    }

    static void Stop(string why) {
        Console.ForegroundColor = ConsoleColor.Yellow;
        Console.WriteLine("\n  " + why + "\n");
        Console.ResetColor();
        Console.WriteLine("  Press any key to close.");
        Console.ReadKey(true);
    }

    static bool PortOpen(int port) {
        try {
            using (var c = new System.Net.Sockets.TcpClient()) {
                var ar = c.BeginConnect("127.0.0.1", port, null, null);
                bool ok = ar.AsyncWaitHandle.WaitOne(500) && c.Connected;
                if (ok) c.EndConnect(ar);
                return ok;
            }
        } catch { return false; }
    }

    static void RunCmd(string dir, string cmd, string args) {
        var p = new Process();
        p.StartInfo = new ProcessStartInfo(cmd, args) {
            WorkingDirectory = dir,
            UseShellExecute = false
        };
        p.Start();
        p.WaitForExit();
    }
}
