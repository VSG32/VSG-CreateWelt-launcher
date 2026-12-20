using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;

namespace VsgUpdater;

internal static class Program
{
    private static string? _logPath;

    private static int Main(string[] args)
    {
        var opts = ParseArgs(args);
        var dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "VSG-CreateWelt");
        _logPath = Path.Combine(dataDir, "logs", "updater.log");

        var pid = opts.GetValueOrDefault("pid") ?? "";
        var newFile = opts.GetValueOrDefault("new") ?? "";
        var target = opts.GetValueOrDefault("target") ?? "";
        var expectedSha = opts.GetValueOrDefault("sha256") ?? "";
        var kind = opts.GetValueOrDefault("kind");

        if (kind is not ("installer" or "portable") || expectedSha.Length != 64 || string.IsNullOrWhiteSpace(newFile) || string.IsNullOrWhiteSpace(target))
        {
            Log("ERROR invalid update arguments");
            return 1;
        }

        Log($"START pid={pid} new={newFile} target={target}");
        if (!WaitForProcess(pid, TimeSpan.FromSeconds(120))) return 6;

        if (!File.Exists(newFile))
        {
            Log("ERROR new file not found");
            return 2;
        }

        try
        {
            var actualSha = Sha256(newFile);
            if (!string.IsNullOrWhiteSpace(expectedSha) &&
                !string.Equals(actualSha, expectedSha.Trim(), StringComparison.OrdinalIgnoreCase))
            {
                Log($"ERROR sha256 mismatch actual={actualSha} expected={expectedSha}");
                return 3;
            }

            var isPortable = kind == "portable";
            if (isPortable)
            {
                // The portable NSIS wrapper can still hold its file after Electron exits.
                var pending = target + "." + Guid.NewGuid().ToString("N") + ".tmp";
                try
                {
                    File.Copy(newFile, pending);
                    for (int attempt = 0; ; attempt++)
                    {
                        try { File.Move(pending, target, true); break; }
                        catch (IOException) when (attempt < 60) { Thread.Sleep(500); }
                        catch (UnauthorizedAccessException) when (attempt < 60) { Thread.Sleep(500); }
                    }
                }
                finally { if (File.Exists(pending)) File.Delete(pending); }
                Log("PORTABLE copied over target");
            }
            else
            {
                var targetDir = Path.GetDirectoryName(target);
                if (string.IsNullOrWhiteSpace(targetDir)) targetDir = Environment.CurrentDirectory;
                var psi = new ProcessStartInfo
                {
                    FileName = newFile,
                    Arguments = $"/S /D={targetDir}",
                    UseShellExecute = false,
                    CreateNoWindow = true
                };
                var installer = Process.Start(psi);
                installer?.WaitForExit();
                Log($"INSTALL exit={installer?.ExitCode}");
                if (installer?.ExitCode != 0)
                {
                    Log("WARN installer returned non-zero; starting previous app");
                }
            }

            if (isPortable)
            {
                try
                {
                    File.Delete(newFile);
                }
                catch
                {
                    // ignore cleanup failure
                }
            }

            if (File.Exists(target))
            {
                var start = new ProcessStartInfo { FileName = target, UseShellExecute = false };
                start.ArgumentList.Add("--updated");
                start.Environment.Remove("PORTABLE_EXECUTABLE_FILE");
                start.Environment.Remove("PORTABLE_EXECUTABLE_DIR");
                Process.Start(start);
                Log("STARTED app");
            }
            else
            {
                Log($"ERROR target missing after update: {target}");
                return 4;
            }
            return 0;
        }
        catch (Exception ex)
        {
            Log($"ERROR {ex}");
            return 5;
        }
    }

    private static Dictionary<string, string> ParseArgs(string[] args)
    {
        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < args.Length; i++)
        {
            var arg = args[i];
            if (!arg.StartsWith("--")) continue;
            var key = arg[2..];
            if (i + 1 < args.Length && !args[i + 1].StartsWith("--"))
            {
                result[key] = args[i + 1];
                i++;
            }
            else
            {
                result[key] = "true";
            }
        }
        return result;
    }

    private static bool WaitForProcess(string pidText, TimeSpan timeout)
    {
        if (!int.TryParse(pidText, out var pid) || pid <= 0) return false;
        try
        {
            using var process = Process.GetProcessById(pid);
            if (process.WaitForExit((int)timeout.TotalMilliseconds)) return true;
            Log($"ERROR pid {pid} still running after timeout");
            return false;
        }
        catch (ArgumentException) { return true; }
    }

    private static string Sha256(string file)
    {
        using var stream = File.OpenRead(file);
        return Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant();
    }

    private static void Log(string line)
    {
        try
        {
            var dir = Path.GetDirectoryName(_logPath!);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
            File.AppendAllText(_logPath!, $"[{DateTimeOffset.UtcNow:O}] {line}{Environment.NewLine}", new UTF8Encoding(false));
        }
        catch
        {
            // Logging must never crash the updater.
        }
    }
}
