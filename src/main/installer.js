const { ensureJava } = require('./java');
const { ensureVanilla } = require('./vanilla');
const { ensureNeoForge } = require('./neoforge');
const { ensureModpack, ensureModpackFromRemote } = require('./modpack');
const { getSettings, patchSettings } = require('./store');
const anticheat = require('./anticheat');
const logger = require('./logger');

function emit(onProgress, data) {
  if (onProgress) onProgress({ at: Date.now(), ...data });
}

async function runInstall({ onProgress, force = false } = {}) {
  const settings = getSettings();
  const instance = settings.instance || 'CreateWelt';
  logger.info('=== Старт установки/проверки лаунчера ===');

  emit(onProgress, { phase: 'start', title: 'Подготовка…', percent: 0 });

  const javaExe = await ensureJava({
    force,
    onProgress: (p) => {
      if (p.phase === 'java-download') {
        const total = p.total || 1;
        const part = Math.min(1, p.received / total);
        emit(onProgress, {
          phase: 'java',
          title: `Скачивание Java 21 (${p.source})…`,
          percent: Math.round(part * 12),
          detail: `${Math.round((p.received || 0) / 1048576)} / ${Math.round(total / 1048576)} МБ`
        });
      } else if (p.phase === 'java-extract') {
        emit(onProgress, { phase: 'java', title: 'Распаковка Java 21…', percent: 13 });
      }
    }
  });
  emit(onProgress, { phase: 'java-done', title: 'Java 21 готова', percent: 15 });

  await ensureVanilla({
    force,
    onProgress: (p) => {
      if (p.phase === 'manifest') emit(onProgress, { phase: 'vanilla', title: 'Получение манифеста Minecraft 1.21.1…', percent: 16 });
      else if (p.phase === 'client') emit(onProgress, { phase: 'vanilla', title: 'Загрузка клиента Minecraft…', percent: 18 });
      else if (p.phase === 'libraries') {
        const part = p.total ? p.done / p.total : 0;
        emit(onProgress, {
          phase: 'vanilla',
          title: 'Скачивание библиотек Minecraft…',
          percent: 20 + Math.round(part * 10),
          detail: p.total ? `${p.done} / ${p.total}` : ''
        });
      } else if (p.phase === 'assets') {
        const part = p.totalBytes ? p.doneBytes / p.totalBytes : 0;
        emit(onProgress, {
          phase: 'vanilla',
          title: 'Скачивание ассетов (звуки, текстуры)…',
          percent: 30 + Math.round(part * 30),
          detail: p.totalBytes ? `${Math.round(p.doneBytes / 1048576)} / ${Math.round(p.totalBytes / 1048576)} МБ` : ''
        });
      } else if (p.phase === 'vanilla-done') {
        emit(onProgress, { phase: 'vanilla', title: 'Minecraft 1.21.1 установлен', percent: 60 });
      }
    }
  });

  emit(onProgress, { phase: 'neoforge', title: 'Загрузка NeoForge 1.21.1…', percent: 62 });
  const nfId = await ensureNeoForge({
    javaExe,
    force,
    onProgress: (p) => {
      if (p.phase === 'neoforge-metadata') emit(onProgress, { phase: 'neoforge', title: `NeoForge ${p.version}: установка…`, percent: 65 });
      else if (p.phase === 'neoforge-install') emit(onProgress, { phase: 'neoforge', title: 'Установка NeoForge (может занять несколько минут)…', percent: 72, indeterminate: true });
      else if (p.phase === 'neoforge-done') emit(onProgress, { phase: 'neoforge', title: `NeoForge ${p.version} установлен`, percent: 85 });
      else if (p.phase === 'neoforge-ready') emit(onProgress, { phase: 'neoforge', title: 'NeoForge уже установлен', percent: 85 });
    }
  });

  emit(onProgress, { phase: 'modpack', title: 'Загрузка сборки CreateWelt с GitHub…', percent: 88 });
  try {
    await ensureModpackFromRemote(instance, {
      force,
      onProgress: (p) => {
        if (p.phase === 'modpack-download') {
          emit(onProgress, {
            phase: 'modpack',
            title: 'Загрузка сборки CreateWelt с GitHub…',
            percent: 88 + Math.round(((p.percent || 0) / 100) * 5),
            detail: p.total ? `${Math.round((p.received || 0) / 1048576)} / ${Math.round(p.total / 1048576)} МБ` : ''
          });
        } else if (p.phase === 'modpack-verify') {
          emit(onProgress, { phase: 'modpack', title: 'Проверка файлов сборки…', percent: 93 });
        }
      }
    });
  } catch (err) {
    logger.warn('Сборка с GitHub недоступна, использую комплект:', err.message);
    emit(onProgress, {
      phase: 'modpack-warning',
      title: 'GitHub недоступен — использую сборку из комплекта',
      percent: 88,
      detail: err.message
    });
    await ensureModpack(instance, {
      force,
      onProgress: (p) => {
        if (p.phase === 'modpack' && typeof p.percent === 'number') {
          emit(onProgress, {
            phase: 'modpack',
            title: 'Распаковка сборки CreateWelt…',
            percent: 88 + Math.round((p.percent / 100) * 7),
            detail: p.total ? `${p.done} / ${p.total} модов` : ''
          });
        }
      }
    });
  }

  emit(onProgress, { phase: 'anticheat', title: 'Загрузка античита с GitHub…', percent: 96 });
  try {
    await anticheat.installFromRemote({
      onProgress: (p) => {
        if (p.phase === 'anticheat-download') {
          emit(onProgress, {
            phase: 'anticheat',
            title: 'Загрузка античита с GitHub…',
            percent: 96 + Math.round(((p.percent || 0) / 100) * 2),
            detail: p.total ? `${Math.round((p.received || 0) / 1048576)} / ${Math.round(p.total / 1048576)} МБ` : ''
          });
        }
      }
    });
  } catch (remoteErr) {
    logger.warn('Античит с GitHub недоступен, использую комплект:', remoteErr.message);
    emit(onProgress, {
      phase: 'anticheat-warning',
      title: 'GitHub недоступен — использую античит из комплекта',
      percent: 97,
      detail: remoteErr.message
    });
    try {
      await anticheat.installFromResources({ force });
    } catch (err) {
      logger.error('Античит не установлен во время первой установки:', err);
      emit(onProgress, {
        phase: 'anticheat-warning',
        title: 'Внимание: античит недоступен',
        percent: 99,
        detail: err.message
      });
    }
  }

  patchSettings({ installed: true, neoforgeVersion: nfId });
  emit(onProgress, { phase: 'done', title: 'Готово!', percent: 100, done: true });
  logger.info('=== Установка завершена ===');
  return { ok: true, neoforgeVersion: nfId };
}

async function verifyAll() {
  const { verifyVanilla } = require('./vanilla');
  const { verifyNeoForge } = require('./neoforge');
  const { verifyModpack } = require('./modpack');
  const settings = getSettings();
  const [vanilla, neoforge, modpack, ac] = await Promise.all([
    verifyVanilla(),
    verifyNeoForge(),
    verifyModpack(settings.instance || 'CreateWelt'),
    anticheat.checkIntegrity()
  ]);
  const ok = vanilla.ok && neoforge.ok && modpack.ok && ac.ok;
  return { ok, vanilla, neoforge, modpack, anticheat: ac };
}

async function reinstallModpack() {
  const settings = getSettings();
  const instance = settings.instance || 'CreateWelt';
  const { ensureModpack, ensureModpackFromRemote } = require('./modpack');
  try {
    return await ensureModpackFromRemote(instance, { force: true });
  } catch (err) {
    logger.warn('Переустановка с GitHub не удалась, использую комплект:', err.message);
    return ensureModpack(instance, { force: true });
  }
}

module.exports = { runInstall, verifyAll, reinstallModpack };
