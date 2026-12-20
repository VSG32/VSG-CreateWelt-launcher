const { getJson, download } = require('./http');

const REPO = /^[\w.-]+\/[\w.-]+$/;

function latestUrl(repo, file) {
  if (!REPO.test(repo) || repo.split('/').some(s => /^\.+$/.test(s))) {
    throw new Error('Укажите репозиторий GitHub в формате владелец/проект.');
  }
  return 'https://github.com/' + repo + '/releases/latest/download/' + file;
}

function manifestUrl(settings, override) {
  const defaultRepo = 'VSG32/VSG-CreateWelt-launcher';
  const url = String(override || settings.update?.url || '').trim();
  if (override || (url && url !== latestUrl(defaultRepo, 'latest.json'))) {
    const github = url.match(/^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+?)(?:\.git|\/releases(?:\/latest)?)?\/?$/i);
    return github ? latestUrl(github[1], 'latest.json') : url;
  }
  return latestUrl(settings.updates?.github_repo || defaultRepo, 'latest.json');
}

// Both endpoints are public. Keep credentials and signed redirect URLs out of logs.
async function withReleaseFallback(url, options, request) {
  const match = url.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/releases\/(latest\/download|download\/[^/]+)\/([^/?#]+)$/i);
  if (!match) return request(url, options);
  try {
    return await request(url, { ...options, attempts: 1 });
  } catch (original) {
    if (options.attempts === 1) throw original;
    // Do not change sources on disk errors or verification failures.
    if (original.code || /Хэш не совпал/.test(original.message)) throw original;
    const [, repo, route, file] = match;
    const endpoint = route === 'latest/download' ? 'latest' : route.replace('download/', 'tags/');
    const release = await getJson('https://api.github.com/repos/' + repo + '/releases/' + endpoint,
      { attempts: 1, timeoutMs: options.timeoutMs || 15000 });
    const asset = release.assets?.find(entry => entry.name === decodeURIComponent(file));
    if (!asset || !Number.isSafeInteger(asset.id)) throw original;
    return request('https://api.github.com/repos/' + repo + '/releases/assets/' + asset.id,
      { ...options, attempts: 1, headers: { Accept: 'application/octet-stream' } });
  }
}

function releaseJson(url, options = {}) {
  return withReleaseFallback(url, options, getJson);
}

function releaseDownload(url, dest, options = {}) {
  return withReleaseFallback(url, options, (source, opts) => download(source, dest, opts));
}

module.exports = { manifestUrl, latestUrl, releaseJson, releaseDownload };
