import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const root = new URL('../', import.meta.url);
const raw = readFileSync(process.env.CATALOG_FILE || new URL('catalog.json', root), 'utf8');
const catalog = JSON.parse(raw);
const publisherKey = '18b4c9c11a3c9f97c4c940ac86151701831819dba430bc2c0204e9e5ee0e2e3b';
const official = 'https://github.com/Sakurapole/guyantools-plugin-marketplace';
const permissions = new Set((
  'workspace.read storage.self ui.contribute ui.main-window ui.tray ui.native-window process.execute native.execute ' +
  'observability.logs network.fetch browser.page.read ssh.profiles.read ssh.sessions.read ssh.sessions.control ' +
  'ssh.sessions.io browser.selection.read browser.link.read browser.downloads.read browser.downloads.takeover ' +
  'network.unrestricted navigation.open desktop.instances.manage system.metrics.read system.notifications ' +
  'system.dialog system.clipboard system.shortcuts files.read files.write downloads.manage jobs.manage media.playback ' +
  'media.preview media.transcode media.tag tools.ffmpeg secrets.self background.resident settings.self background.run ' +
  'models.execute commands.execute android.devices.read android.sessions.read android.sessions.control ' +
  'android.audio.playback android.otg.control android.fastboot.read android.fastboot.reboot ftp.profiles.read ' +
  'ftp.sessions.read ftp.sessions.connect ftp.directories.read ftp.transfers.create data.user.read data.project.read ' +
  'knowledge.read knowledge.write todo.read todo.write data.settings.read'
).split(' '));
const reserved = new Set(['guyantools.desktop-widgets', 'guyantools.screenshot-native',
  'guyantools.image-enhancement', 'guyantools.knowledge-text', 'guyantools.knowledge-drawio',
  'guyantools.knowledge-excalidraw']);
const idPattern = /^[a-z0-9][a-z0-9.-]*$/;
const semver = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/;
const sha = /^[a-f0-9]{64}$/;
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
function check(condition, message) {
  if (!condition) throw new Error('Invalid catalog: ' + message);
}
function signature(value, payload, pin) {
  check(value?.algorithm === 'ed25519', 'missing Ed25519 signature');
  const key = createPublicKey(value.publicKey);
  check(key.asymmetricKeyType === 'ed25519' &&
    (!pin || digest(key.export({ type: 'spki', format: 'der' })) === pin) &&
    verify(null, Buffer.from(payload), key, Buffer.from(value.signature, 'base64')), 'invalid publisher signature');
}
function validate(entry) {
  const id = entry.id;
  check(idPattern.test(id) && !reserved.has(id) && semver.test(entry.version) &&
    typeof entry.name === 'string' && entry.name.trim(), 'identity ' + id);
  check(/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(entry.repository) &&
    ['branch', 'tag', 'commit'].includes(entry.refType) && entry.ref &&
    /^[a-f0-9]{40}$/.test(entry.resolvedCommit) &&
    /^[a-z0-9_./-]+\.json$/i.test(entry.manifestPath) && !entry.manifestPath.includes('..') &&
    !entry.manifestPath.startsWith('/'), 'repository or pin ' + id);
  check(Array.isArray(entry.permissions) && new Set(entry.permissions).size === entry.permissions.length &&
    entry.permissions.every((p) => permissions.has(p)), 'permission summary ' + id);
  check(Array.isArray(entry.capabilities), 'capabilities ' + id);
  const capabilities = new Set();
  for (const cap of entry.capabilities) {
    check(cap && idPattern.test(cap.id) && !capabilities.has(cap.id) &&
      (['media-source', 'metadata-provider', 'transformer', 'importer', 'service'].includes(cap.kind) ||
       (idPattern.test(cap.kind) && cap.kind.includes('.'))) &&
      Array.isArray(cap.operations) && cap.operations.length &&
      cap.operations.every((op) => typeof op === 'string' && op.trim()), 'capability ' + id);
    capabilities.add(cap.id);
  }
  if (entry.runtime === 'native-ui') {
    check(entry.trustLevel === 'trusted' && entry.permissions.includes('ui.native-window') &&
      entry.packageUrl && entry.nativeUi?.protocolVersion === 1 &&
      ['slint', 'gpui', 'wgpu'].includes(entry.nativeUi.backend) &&
      Object.keys(entry.nativeUi.entry || {}).length > 0 &&
      Object.values(entry.nativeUi.entry).every((p) => /^bin\/[\w.-]+$/.test(p)), 'native declaration ' + id);
  } else {
    check(entry.trustLevel === 'sandboxed' && !entry.nativeUi &&
      !entry.permissions.some((p) => ['ui.native-window', 'ui.main-window'].includes(p)), 'trust level ' + id);
  }
  if (entry.packageUrl !== undefined) {
    const prefix = entry.repository.replace(/\.git$/, '') + '/releases/download/' + entry.ref + '/';
    check(entry.refType === 'tag' && /^[a-z0-9][a-z0-9._+-]{0,127}$/i.test(entry.ref) &&
      entry.packageUrl.startsWith(prefix) && /^[a-z0-9][a-z0-9._+-]{0,199}\.zip$/i.test(entry.packageUrl.slice(prefix.length)) &&
      sha.test(entry.packageSha256) && sha.test(entry.manifestSha256) && entry.hostVersionRange && entry.pluginApiVersion &&
      (entry.runtime === 'native-ui' || (entry.runtime === 'worker' && entry.workerRuntime === 'pooled' && entry.executionApiVersion === 1)),
      'release package ' + id);
    if (entry.platforms !== undefined)
      check(Array.isArray(entry.platforms) && entry.platforms.length &&
        entry.platforms.every((p) => /^[a-z0-9]+-[a-z0-9]+$/.test(p)), 'platforms ' + id);
    signature(entry.signature, [id, entry.version, entry.packageSha256].join('\n'),
      entry.repository === official ? publisherKey : undefined);
  }
}

async function get(url, limit, zip = false) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      let response = await fetch(url, { signal: AbortSignal.timeout(90000), redirect: 'manual' });
      if (zip && [301, 302, 303, 307, 308].includes(response.status)) {
        const target = new URL(response.headers.get('location'));
        check(['release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(target.hostname) &&
          target.protocol === 'https:' && !target.username && !target.password && !target.port, 'unexpected redirect');
        await response.body?.cancel();
        response = await fetch(target, { signal: AbortSignal.timeout(90000), redirect: 'error' });
      }
      check(response.ok && response.body, 'HTTP ' + response.status + ' ' + url);
      const hash = createHash('sha256');
      const chunks = [];
      let bytes = 0;
      for await (const part of response.body) {
        bytes += part.length;
        check(bytes <= limit, 'oversized file');
        hash.update(part);
        if (!zip) chunks.push(part);
      }
      return { sha256: hash.digest('hex'), bytes: Buffer.concat(chunks) };
    } catch (error) {
      if (attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
}

async function remote(entry) {
  const repo = entry.repository.slice('https://github.com/'.length).replace(/\.git$/, '');
  const url = 'https://raw.githubusercontent.com/' + repo + '/' + entry.resolvedCommit + '/' + entry.manifestPath;
  const file = await get(url, 2 * 1024 * 1024);
  if (entry.manifestSha256) check(file.sha256 === entry.manifestSha256, 'manifest hash ' + entry.id);
  const manifest = JSON.parse(file.bytes.toString());
  for (const key of ['id', 'version', 'permissions', 'capabilities', 'trustLevel', 'runtime', 'nativeUi',
    'workerRuntime', 'executionApiVersion', 'hostVersionRange', 'pluginApiVersion', 'uiApiVersion']) {
    if (entry[key] !== undefined) check(isDeepStrictEqual(entry[key], manifest[key]), key + ' mismatch ' + entry.id);
  }
  if (entry.packageUrl) {
    const zip = await get(entry.packageUrl, 512 * 1024 * 1024, true);
    check(zip.sha256 === entry.packageSha256, 'archive hash ' + entry.id);
  }
}

check(catalog.schemaVersion === '1.0' && catalog.marketplaceId === 'sakurapole' &&
  catalog.name && Array.isArray(catalog.plugins), 'envelope');
const { signature: signed, ...body } = catalog;
signature(signed, JSON.stringify(body), publisherKey);
const ids = new Set(), entries = [];
for (const item of catalog.plugins) {
  check(!ids.has(item.id), 'duplicate plugin ' + item.id);
  ids.add(item.id);
  const { releases = [], ...current } = item;
  check(Array.isArray(releases) && releases.length <= 100, 'release history ' + item.id);
  const versions = new Set();
  for (const entry of [current, ...releases]) {
    check(entry.id === item.id && !entry.releases && !versions.has(entry.version), 'version history ' + item.id);
    versions.add(entry.version);
    validate(entry);
    entries.push(entry);
  }
  if (!process.env.CATALOG_FILE)
    check(isDeepStrictEqual(item, JSON.parse(readFileSync(new URL('plugins/' + item.id + '.json', root), 'utf8'))),
      'plugin index mismatch ' + item.id);
}
if (process.env.CATALOG_VALIDATE_REMOTE === '1') {
  const queue = [...entries];
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (queue.length) await remote(queue.shift());
  }));
}
console.log('Validated', ids.size, 'plugins and', entries.length, 'releases');
