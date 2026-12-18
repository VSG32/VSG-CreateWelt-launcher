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
        var extraArgs = opts.GetValueOrDefault("args") ?? "";

        if (string.IsNullOrWhiteSpace(newFile) || string.IsNullOrWhiteSpace(target))
        {
            Log("ERROR missing --new or --target");
            return 1;
        }

        Log($"START pid={pid} new={newFile} target={target}");
        WaitForProcess(pid, TimeSpan.FromSeconds(120));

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

            var isPortable = Path.GetFileName(newFile).Contains("portable", StringComparison.OrdinalIgnoreCase);
            if (isPortable)
            {
                File.Copy(newFile, target, true);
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
                foreach (var arg in SplitArgs(extraArgs)) start.ArgumentList.Add(arg);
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

    private static void WaitForProcess(string pidText, TimeSpan timeout)
    {
        if (!int.TryParse(pidText, out var pid) || pid <= 0) return;
        try
        {
            using var process = Process.GetProcessById(pid);
            var started = DateTime.UtcNow;
            while (!process.HasExited && DateTime.UtcNow - started < timeout)
            {
                Thread.Sleep(500);
            }
            if (!process.HasExited)
            {
                Log($"WARN pid {pid} still running after timeout; continuing");
            }
        }
        catch
        {
            // Process already gone.
        }
    }

    private static string Sha256(string file)
    {
        using var stream = File.OpenRead(file);
        return Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant();
    }

    private static IEnumerable<string> SplitArgs(string input)
    {
        if (string.IsNullOrWhiteSpace(input)) yield break;
        var current = new StringBuilder();
        var quote = '\0';
        foreach (var ch in input)
        {
            if (quote != '\0')
            {
                if (ch == quote) quote = '\0';
                else current.Append(ch);
            }
            else if (ch == '"' || ch == '\'')
            {
                quote = ch;
            }
            else if (char.IsWhiteSpace(ch))
            {
                if (current.Length > 0)
                {
                    yield return current.ToString();
                    current.Clear();
                }
            }
            else
            {
                current.Append(ch);
            }
        }
        if (current.Length > 0) yield return current.ToString();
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
