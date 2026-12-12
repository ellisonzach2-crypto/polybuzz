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

        if (File.Exists(ollamaPath)) {
            try {
                var procs = Process.GetProcessesByName("ollama");
                if (procs.Length == 0) {
                    Console.WriteLine("  Starting Ollama AI...");
                    var psi = new ProcessStartInfo(ollamaPath, "serve") {
                        WindowStyle = ProcessWindowStyle.Hidden,
                        CreateNoWindow = true
                    };
                    Process.Start(psi);
                    Thread.Sleep(3000);
                    Console.WriteLine("  Ollama started.");
                } else {
                    Console.WriteLine("  Ollama already running.");
                }
            } catch { Console.WriteLine("  Could not start Ollama - will use online AI."); }
        } else {
            Console.WriteLine("  Ollama not found - will use online AI fallback.");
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
