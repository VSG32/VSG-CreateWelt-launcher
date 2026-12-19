using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace VsgAnticheat;

internal static class Program
{
    private static readonly string[] HeuristicPatterns =
    {
        "killaura", "kill_aura", "aimbot", "aim_assist", "triggerbot", "autoclicker",
        "xray", "x-ray", "fullbright", "nofall", "no_fall", "antiknockback",
        "nuker", "reachhack", "hitbox", "tracers", "nametags", "storageesp",
        "baritone", "wurst", "wurstclient", "meteor-client", "meteorclient",
        "impactclient", "futureclient", "aristois", "rusherhack", "bleachhack",
        "lambda-client", "konas", "pyroclient", "gamesense", "liquidbounce",
        "astolfo", "entropyclient", "sigma-client", "vape", "packet-crasher",
        "crashmod", "anticheat-bypass", "acbypass", "disabler"
    };

    private static string? _logPath;
    private static readonly object LogLock = new();

    private sealed class BlockEntry
    {
        [JsonPropertyName("sha256")] public string? Sha256 { get; set; }
        [JsonPropertyName("sha1")] public string? Sha1 { get; set; }
        [JsonPropertyName("filename")] public string? Filename { get; set; }
        [JsonPropertyName("modid")] public string? ModId { get; set; }
        [JsonPropertyName("platform")] public string? Platform { get; set; }
        [JsonPropertyName("version")] public string? Version { get; set; }
        [JsonPropertyName("category")] public string? Category { get; set; }
        [JsonPropertyName("reason")] public string? Reason { get; set; }
        [JsonPropertyName("severity")] public string? Severity { get; set; }
    }

    private sealed class BlockList
    {
        [JsonPropertyName("version")] public int Version { get; set; } = 1;
        [JsonPropertyName("updatedAt")] public string? UpdatedAt { get; set; }
        [JsonPropertyName("entries")] public List<BlockEntry> Entries { get; set; } = new();
    }

    private sealed class WhiteEntry
    {
        [JsonPropertyName("sha256")] public string? Sha256 { get; set; }
        [JsonPropertyName("filename")] public string? Filename { get; set; }
        [JsonPropertyName("modid")] public string? ModId { get; set; }
        [JsonPropertyName("confirmed")] public bool Confirmed { get; set; }
    }

    private sealed class WhiteList
    {
        [JsonPropertyName("entries")] public List<WhiteEntry> Entries { get; set; } = new();
    }

    private sealed class Finding
    {
        [JsonPropertyName("file")] public string File { get; set; } = "";
        [JsonPropertyName("reason")] public string Reason { get; set; } = "";
        [JsonPropertyName("category")] public string Category { get; set; } = "";
        [JsonPropertyName("severity")] public string Severity { get; set; } = "";
        [JsonPropertyName("sha256")] public string Sha256 { get; set; } = "";
        [JsonPropertyName("matchType")] public string MatchType { get; set; } = "";
        [JsonPropertyName("matchValue")] public string MatchValue { get; set; } = "";
    }

    private sealed class Suspicious
    {
        [JsonPropertyName("file")] public string File { get; set; } = "";
        [JsonPropertyName("reasons")] public List<string> Reasons { get; set; } = new();
        [JsonPropertyName("severity")] public string Severity { get; set; } = "warning";
    }

    private sealed class Report
    {
        [JsonPropertyName("tool")] public string Tool { get; set; } = "VSG-Anticheat";
        [JsonPropertyName("version")] public string Version { get; set; } = "1.1.1";
        [JsonPropertyName("nonce")] public string Nonce { get; set; } = "";
        [JsonPropertyName("timestamp")] public string Timestamp { get; set; } = "";
        [JsonPropertyName("selfSha256")] public string SelfSha256 { get; set; } = "";
        [JsonPropertyName("scanDir")] public string ScanDir { get; set; } = "";
        [JsonPropertyName("scanned")] public int Scanned { get; set; }
        [JsonPropertyName("removed")] public List<Finding> Removed { get; set; } = new();
        [JsonPropertyName("quarantined")] public List<Finding> Quarantined { get; set; } = new();
        [JsonPropertyName("suspicious")] public List<Suspicious> Suspicious { get; set; } = new();
        [JsonPropertyName("whitelisted")] public List<string> Whitelisted { get; set; } = new();
        [JsonPropertyName("errors")] public List<string> Errors { get; set; } = new();
    }

    private sealed class JarMeta
    {
        public HashSet<string> ModIds { get; } = new(StringComparer.OrdinalIgnoreCase);
        public string DisplayName { get; set; } = "";
    }

    private static int Main(string[] args)
    {
        var opts = ParseArgs(args);
        _logPath = opts.TryGetValue("log", out var logArg) && !string.IsNullOrWhiteSpace(logArg)
            ? logArg
            : Path.Combine(AppContext.BaseDirectory, "last_run.log");

        var nonce = opts.GetValueOrDefault("nonce") ?? "none";
        var selfHash = ComputeSelfHash();
        var started = DateTimeOffset.UtcNow;

        if (opts.TryGetValue("expected-sha256", out var expected) && !string.IsNullOrWhiteSpace(expected))
        {
            if (!string.Equals(expected.Trim(), selfHash, StringComparison.OrdinalIgnoreCase))
            {
                Log($"FAIL {nonce} {started:O} {selfHash} expected={expected}");
                return 3;
            }
        }

        Log($"OK {nonce} {started:O} {selfHash}");

        if (opts.ContainsKey("selftest"))
        {
            Log($"SELFTEST {nonce} OK");
            return 0;
        }

        var scanRoot = opts.GetValueOrDefault("scan-root");
        var scanDir = opts.GetValueOrDefault("scan");
        var recursive = !string.IsNullOrWhiteSpace(scanRoot);
        var scanTarget = recursive ? scanRoot : scanDir;
        if (string.IsNullOrWhiteSpace(scanTarget) || !Directory.Exists(scanTarget))
        {
            Log($"ERROR {nonce} scan directory not found: {scanTarget}");
            return 2;
        }

        try
        {
            var report = Scan(scanTarget!, nonce, selfHash, opts, recursive);
            var reportPath = opts.GetValueOrDefault("report");
            if (!string.IsNullOrWhiteSpace(reportPath))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(reportPath)!);
                File.WriteAllText(reportPath, JsonSerializer.Serialize(report, JsonOptions()), new UTF8Encoding(false));
            }
            Log($"DONE {nonce} scanned={report.Scanned} removed={report.Removed.Count} quarantined={report.Quarantined.Count} suspicious={report.Suspicious.Count}");
            return 0;
        }
        catch (Exception ex)
        {
            Log($"ERROR {nonce} {ex.GetType().Name}: {ex.Message}");
            return 4;
        }
    }

    private static JsonSerializerOptions JsonOptions() => new()
    {
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private static Dictionary<string, string> ParseArgs(string[] args)
    {
        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < args.Length; i++)
        {
            var a = args[i];
            if (!a.StartsWith("--")) continue;
            var key = a[2..];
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

    private static void Log(string line)
    {
        try
        {
            var dir = Path.GetDirectoryName(_logPath!);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
            lock (LogLock)
            {
                using var fs = new FileStream(_logPath!, FileMode.Append, FileAccess.Write, FileShare.ReadWrite | FileShare.Delete);
                using var sw = new StreamWriter(fs, new UTF8Encoding(false));
                sw.WriteLine(line);
                sw.Flush();
                fs.Flush(true);
            }
        }
        catch
        {
            // Logging must never crash the tool.
        }
    }

    private static string ComputeSelfHash()
    {
        try
        {
            var path = Environment.ProcessPath ?? Assembly.GetExecutingAssembly().Location;
            using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            using var sha = SHA256.Create();
            return Convert.ToHexString(sha.ComputeHash(fs)).ToLowerInvariant();
        }
        catch
        {
            return "unknown";
        }
    }

    private static string HashFile(string path, Func<HashAlgorithm> factory, bool lower = true)
    {
        using var algo = factory();
        using var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite);
        var hex = Convert.ToHexString(algo.ComputeHash(fs));
        return lower ? hex.ToLowerInvariant() : hex;
    }

    private static BlockList LoadBlockList(Dictionary<string, string> opts)
    {
        var options = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };
        try
        {
            if (opts.TryGetValue("blocklist", out var path) && !string.IsNullOrWhiteSpace(path) && File.Exists(path))
            {
                var bytes = File.ReadAllBytes(path);
                if (opts.TryGetValue("blocklist-sha256", out var expected) && !string.IsNullOrWhiteSpace(expected))
                {
                    var actual = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
                    if (!string.Equals(actual, expected.Trim(), StringComparison.OrdinalIgnoreCase))
                    {
                        Log($"BLOCKLIST hash mismatch, using embedded copy ({actual} != {expected})");
                    }
                    else
                    {
                        return DeserializeBlockList(bytes, options);
                    }
                }
                else
                {
                    return DeserializeBlockList(bytes, options);
                }
            }
        }
        catch (Exception ex)
        {
            Log($"BLOCKLIST external load failed: {ex.Message}");
        }

        var asm = Assembly.GetExecutingAssembly();
        using var stream = asm.GetManifestResourceStream("blocklist.json");
        if (stream == null) return new BlockList();
        using var ms = new MemoryStream();
        stream.CopyTo(ms);
        return DeserializeBlockList(ms.ToArray(), options);
    }

    private static BlockList DeserializeBlockList(byte[] bytes, JsonSerializerOptions options)
    {
        var text = Encoding.UTF8.GetString(bytes).TrimStart('\uFEFF');
        if (text.TrimStart().StartsWith("["))
        {
            var arr = JsonSerializer.Deserialize<List<BlockEntry>>(text, options) ?? new List<BlockEntry>();
            return new BlockList { Entries = arr };
        }
        return JsonSerializer.Deserialize<BlockList>(text, options) ?? new BlockList();
    }

    private static WhiteList LoadWhiteList(Dictionary<string, string> opts)
    {
        if (!opts.TryGetValue("whitelist", out var path) || string.IsNullOrWhiteSpace(path) || !File.Exists(path))
            return new WhiteList();
        try
        {
            var data = JsonSerializer.Deserialize<WhiteList>(
                File.ReadAllText(path),
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
            return data ?? new WhiteList();
        }
        catch
        {
            return new WhiteList();
        }
    }

    private static Report Scan(string scanDir, string nonce, string selfHash, Dictionary<string, string> opts, bool recursive)
    {
        var report = new Report
        {
            Nonce = nonce,
            Timestamp = DateTimeOffset.UtcNow.ToString("O"),
            SelfSha256 = selfHash,
            ScanDir = scanDir
        };
        var block = LoadBlockList(opts);
        var white = LoadWhiteList(opts);
        var quarantineRoot = Path.Combine(AppContext.BaseDirectory, "quarantine", DateTime.Now.ToString("yyyyMMdd-HHmmss"));
        var files = (recursive
                ? Directory.EnumerateFiles(scanDir, "*", SearchOption.AllDirectories).Where(IsInsideModsFolder)
                : Directory.EnumerateFiles(scanDir))
            .Where(f => f.EndsWith(".jar", StringComparison.OrdinalIgnoreCase) || f.EndsWith(".zip", StringComparison.OrdinalIgnoreCase))
            .ToList();

        foreach (var file in files)
        {
            var name = recursive ? Path.GetRelativePath(scanDir, file) : Path.GetFileName(file);
            var baseName = Path.GetFileName(file);
            report.Scanned++;
            try
            {
                var sha256 = HashFile(file, SHA256.Create);
                var sha1 = HashFile(file, SHA1.Create);

                var meta = ReadMetadata(file);
                var wl = white.Entries.FirstOrDefault(w =>
                    w.Confirmed &&
                    ((!string.IsNullOrWhiteSpace(w.Sha256) && string.Equals(w.Sha256, sha256, StringComparison.OrdinalIgnoreCase)) ||
                     (!string.IsNullOrWhiteSpace(w.Filename) && string.Equals(w.Filename, baseName, StringComparison.OrdinalIgnoreCase)) ||
                     (!string.IsNullOrWhiteSpace(w.ModId) && meta.ModIds.Contains(w.ModId!))));
                if (wl != null)
                {
                    report.Whitelisted.Add(name);
                    continue;
                }
                BlockEntry? match = null;
                var matchType = "";
                var matchValue = "";
                var hashMatch = block.Entries.FirstOrDefault(e =>
                    (!string.IsNullOrWhiteSpace(e.Sha256) && string.Equals(e.Sha256, sha256, StringComparison.OrdinalIgnoreCase)) ||
                    (!string.IsNullOrWhiteSpace(e.Sha1) && string.Equals(e.Sha1, sha1, StringComparison.OrdinalIgnoreCase)));
                if (hashMatch != null)
                {
                    match = hashMatch;
                    matchType = "hash";
                    matchValue = sha256;
                }
                else
                {
                    var nameMatch = block.Entries.FirstOrDefault(e =>
                        !string.IsNullOrWhiteSpace(e.Filename) && string.Equals(e.Filename, baseName, StringComparison.OrdinalIgnoreCase));
                    if (nameMatch != null)
                    {
                        match = nameMatch;
                        matchType = "filename";
                        matchValue = baseName;
                    }
                    else
                    {
                        var idMatch = block.Entries.FirstOrDefault(e =>
                            !string.IsNullOrWhiteSpace(e.ModId) && meta.ModIds.Contains(e.ModId!));
                        if (idMatch != null)
                        {
                            match = idMatch;
                            matchType = "modid";
                            matchValue = idMatch.ModId ?? "";
                        }
                    }
                }

                if (match != null)
                {
                    var severity = (match.Severity ?? "warning").ToLowerInvariant();
                    var finding = new Finding
                    {
                        File = name,
                        Reason = match.Reason ?? match.Category ?? "cheat",
                        Category = match.Category ?? "",
                        Severity = severity,
                        Sha256 = sha256,
                        MatchType = matchType,
                        MatchValue = matchValue
                    };
                    // Критическое удаление — только при точном совпадении SHA-256/SHA-1.
                    if (severity == "critical" && matchType == "hash")
                    {
                        try
                        {
                            File.Delete(file);
                            report.Removed.Add(finding);
                            Log($"REMOVED {name} reason={finding.Reason} match=hash value={matchValue}");
                        }
                        catch (Exception ex)
                        {
                            Quarantine(file, quarantineRoot, report, finding, ex);
                        }
                    }
                    else
                    {
                        if (severity == "critical") finding.Severity = "warning";
                        Quarantine(file, quarantineRoot, report, finding, null);
                    }
                    continue;
                }

                var reasons = new List<string>();
                var lower = baseName.ToLowerInvariant();
                foreach (var pattern in HeuristicPatterns)
                {
                    if (lower.Contains(pattern, StringComparison.Ordinal)) reasons.Add($"filename:{pattern}");
                }
                foreach (var id in meta.ModIds)
                {
                    var lid = id.ToLowerInvariant();
                    foreach (var pattern in HeuristicPatterns)
                    {
                        if (lid.Contains(pattern, StringComparison.Ordinal)) reasons.Add($"modid:{pattern}");
                    }
                }
                foreach (var hit in FindSuspiciousClasses(file))
                {
                    reasons.Add(hit);
                }
                if (reasons.Count > 0)
                {
                    report.Suspicious.Add(new Suspicious
                    {
                        File = name,
                        Reasons = reasons.Distinct().Take(20).ToList()
                    });
                    Log($"SUSPICIOUS {name} match=heuristic {string.Join(",", reasons.Take(5))}");
                }
            }
            catch (Exception ex)
            {
                report.Errors.Add($"{name}: {ex.Message}");
                Log($"ERROR scanning {name}: {ex.Message}");
            }
        }

        return report;
    }

    private static bool IsInsideModsFolder(string path)
    {
        var parts = path.Split(new[] { Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar }, StringSplitOptions.RemoveEmptyEntries);
        return parts.Any(p => string.Equals(p, "mods", StringComparison.OrdinalIgnoreCase));
    }

    private static void Quarantine(string file, string quarantineRoot, Report report, Finding finding, Exception? cause)
    {
        try
        {
            Directory.CreateDirectory(quarantineRoot);
            var dest = Path.Combine(quarantineRoot, Path.GetFileName(file));
            if (File.Exists(dest)) dest = Path.Combine(quarantineRoot, $"{Guid.NewGuid():N}-{Path.GetFileName(file)}");
            File.Move(file, dest);
            report.Quarantined.Add(finding);
            Log($"QUARANTINED {Path.GetFileName(file)} reason={finding.Reason} match={finding.MatchType} value={finding.MatchValue}");
        }
        catch (Exception ex)
        {
            report.Errors.Add($"{Path.GetFileName(file)}: quarantine failed: {ex.Message}");
            Log($"ERROR quarantine {Path.GetFileName(file)}: {ex.Message} {cause?.Message}");
        }
    }

    private static JarMeta ReadMetadata(string jarPath)
    {
        var meta = new JarMeta();
        try
        {
            using var archive = ZipFile.OpenRead(jarPath);
            var candidates = new[]
            {
                "META-INF/neoforge.mods.toml",
                "META-INF/mods.toml",
                "fabric.mod.json",
                "META-INF/MANIFEST.MF"
            };
            foreach (var candidate in candidates)
            {
                var entry = archive.GetEntry(candidate);
                if (entry == null) continue;
                var text = ReadEntryText(entry);
                if (string.IsNullOrEmpty(text)) continue;
                foreach (Match m in Regex.Matches(text, "modId\\s*=\\s*\"([^\"]+)\"", RegexOptions.IgnoreCase))
                    meta.ModIds.Add(m.Groups[1].Value);
                foreach (Match m in Regex.Matches(text, "\"id\"\\s*:\\s*\"([^\"]+)\"", RegexOptions.IgnoreCase))
                    meta.ModIds.Add(m.Groups[1].Value);
                if (string.IsNullOrEmpty(meta.DisplayName))
                {
                    var dn = Regex.Match(text, "displayName\\s*=\\s*\"([^\"]+)\"", RegexOptions.IgnoreCase);
                    if (dn.Success) meta.DisplayName = dn.Groups[1].Value;
                }
            }
        }
        catch
        {
            // Unreadable jar: heuristics in Scan handle it.
        }
        return meta;
    }

    private static string? ReadEntryText(ZipArchiveEntry entry)
    {
        if (entry.Length > 2 * 1024 * 1024) return null;
        using var stream = entry.Open();
        using var reader = new StreamReader(stream, Encoding.UTF8, true, 4096, leaveOpen: true);
        return reader.ReadToEnd();
    }

    private static IEnumerable<string> FindSuspiciousClasses(string jarPath)
    {
        var found = new List<string>();
        try
        {
            using var archive = ZipFile.OpenRead(jarPath);
            foreach (var entry in archive.Entries)
            {
                if (!entry.FullName.EndsWith(".class", StringComparison.OrdinalIgnoreCase)) continue;
                var name = entry.FullName.ToLowerInvariant();
                foreach (var pattern in HeuristicPatterns)
                {
                    if (name.Contains(pattern, StringComparison.Ordinal))
                    {
                        found.Add($"class:{pattern}");
                        break;
                    }
                }
                if (found.Count >= 5) break;
            }
        }
        catch
        {
            // Ignore malformed archives.
        }
        return found;
    }
}
