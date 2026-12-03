// Règle « reuse before build » de la CI (.woodpecker/usine/reutilisation.mjs) : une brique locale neuve est repérée
// dès son premier fichier directement sous sa racine (packages/<x>/…, src/engines/<x>/…), pas seulement plus profond.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

const SCRIPT = resolve(__dirname, '../.woodpecker/usine/reutilisation.mjs');
let dir: string;
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });
const git = (...args: string[]): string => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
const put = (path: string, text: string): void => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'reutilisation-'));
    git('init', '-q');
    put('.woodpecker/usine/briques.json', JSON.stringify({ repo: 'jeu', decided: [], derogations: {} }));
    git('add', '.woodpecker/usine/briques.json');
    git('commit', '-q', '-m', 'base');
});

it('a new local brick is reported from its first file right under its root', () => {
    put('packages/neuf/index.ts', 'export {};\n');
    put('src/engines/moteur/index.ts', 'export {};\n');
    put('packages/LISEZMOI.md', 'pas une brique\n');
    git('add', 'packages/neuf/index.ts', 'src/engines/moteur/index.ts', 'packages/LISEZMOI.md');
    git('commit', '-q', '-m', 'briques');
    execFileSync(process.execPath, [SCRIPT, '--base', 'HEAD~1'], { cwd: dir, encoding: 'utf8' });
    const rapport = JSON.parse(readFileSync(join(dir, 'reutilisation-rapport.json'), 'utf8')) as { status: string; uncovered: string[] };
    expect(rapport.status).toBe('non-couvert');
    expect(rapport.uncovered).toEqual(['local:jeu:packages/neuf', 'local:jeu:src/engines/moteur']);
});

function nouvellesBriques(): string[] {
    execFileSync(process.execPath, [SCRIPT, '--base', 'HEAD~1'], { cwd: dir, encoding: 'utf8' });
    return (JSON.parse(readFileSync(join(dir, 'reutilisation-rapport.json'), 'utf8')) as { new: string[] }).new;
}

it('a changed image tag and an image in a suffixed Dockerfile are reported', () => {
    put('Dockerfile', 'FROM base:ancienne\n');
    git('add', 'Dockerfile');
    git('commit', '-q', '-m', 'image initiale');
    put('Dockerfile', 'FROM base:nouvelle\n');
    put('Dockerfile.ci', 'FROM outils:verification\n');
    git('add', 'Dockerfile', 'Dockerfile.ci');
    git('commit', '-q', '-m', 'images');
    expect(nouvellesBriques()).toEqual(['docker:base@nouvelle', 'docker:outils@verification']);
});

it('changing only the digest of a tagged image is reported', () => {
    const image = 'registre:5000/base:stable';
    put('Dockerfile', `FROM ${image}@sha256:${'a'.repeat(64)}\n`);
    git('add', 'Dockerfile');
    git('commit', '-q', '-m', 'image initiale');
    const digest = `sha256:${'b'.repeat(64)}`;
    put('Dockerfile', `FROM ${image}@${digest}\n`);
    git('add', 'Dockerfile');
    git('commit', '-q', '-m', 'image mise à jour');
    expect(nouvellesBriques()).toEqual([`docker:registre:5000/base@stable@${digest}`]);
});
