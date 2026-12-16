using System;
using System.Diagnostics;
using System.IO;
using System.Threading;

class Program {
    static void Main() {
        Console.Title = "PolyBuzz - AI Character Chat";
        Console.ForegroundColor = ConsoleColor.Magenta;
        Console.WriteLine("\n  ========================================");
        Console.WriteLine("       PolyBuzz - AI Character Chat");
        Console.WriteLine("     Free Forever - No Filters - Fast");
        Console.WriteLine("  ========================================\n");
        Console.ResetColor();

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
            } catch { Console.WriteLine("  Could not start the PC AI - the app will use on-device AI."); }
        } else {
            Console.WriteLine("  Ollama not found - the app will use on-device AI.");
        }

        string dir = AppDomain.CurrentDomain.BaseDirectory;
        if (!Directory.Exists(Path.Combine(dir, "node_modules"))) {
            Console.WriteLine("  Installing dependencies...");
            RunCmd(dir, "npm", "install");
            Console.WriteLine("  Done.");
        }

        Console.ForegroundColor = ConsoleColor.Green;
        Console.WriteLine("\n  Starting PolyBuzz...\n");
        Console.ResetColor();

        try { Process.Start(new ProcessStartInfo("http://localhost:3000") { UseShellExecute = true }); }
        catch { }

        Console.WriteLine("  ========================================");
        Console.ForegroundColor = ConsoleColor.Cyan;
        Console.WriteLine("   PC:  http://localhost:3000  (opened!)");
        Console.ResetColor();
        Console.WriteLine("  ========================================\n");
        Console.WriteLine("   iPHONE: Connect to same WiFi, open");
        Console.WriteLine("   Safari, go to the Network URL below,");
        Console.WriteLine("   tap Share > Add to Home Screen.\n");
        Console.WriteLine("   ANDROID: Same steps, use Chrome,");
        Console.WriteLine("   tap Install or Add to Home Screen.\n");
        Console.WriteLine("  Press any key to stop.\n");

        var server = new Process();
        server.StartInfo = new ProcessStartInfo("node", "server.js") {
            WorkingDirectory = dir,
            UseShellExecute = false
        };
        server.Start();
        Console.ReadKey(true);
        try { server.Kill(); } catch { }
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
