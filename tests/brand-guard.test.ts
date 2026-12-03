// Repris de capsule-panic (tests/brand-guard.test.ts), liste étendue aux jeux de tuiles.
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { publicLines } from '../scripts/public-files';
import { manifest } from '../apps/web/pwa-manifest';
import { it, expect } from 'vitest';
// Noms coupés en morceaux pour que la garde ne se dénonce pas elle-même.
const forbidden = [['qw', 'irkle'], ['qw', 'arkle'], ['mind', 'ware'], ['scrab', 'ble'], ['rummi', 'kub'], ['ingen', 'ious'], ['mar', 'io'], ['nin', 'tendo'],
    ['tet', 'ris'], ['pac', '-man'], ['soko', 'ban']].map(parts => parts.join(''));
const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const brand = new RegExp(`\\b(?:${forbidden.map(escape).join('|')})\\b`, 'i');
// Le nom de travail se reconnaît aussi collé à un autre mot, dans un identifiant par exemple.
const workName = new RegExp(['qw', '[ia]rkle'].join(''), 'i');
const ticket = /\b[A-Z]{2,10}-\d+\b/;
const bad = (line: string): boolean => brand.test(line) || workName.test(line) || ticket.test(line);
it('public text has no commercial names or internal ticket identifiers', () => {
    const violations = publicLines(process.cwd()).filter(({ line }) => bad(line)).map(({ file, number }) => `${file}:${number}`);
    expect(violations).toEqual([]);
});
// La CI du dépôt (.woodpecker, dossier en point écarté du texte public) est livrée aussi : même garde.
it('the CI files have no commercial names or internal ticket identifiers', () => {
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
        .flatMap(e => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
    const files = walk('.woodpecker');
    expect(files.length).toBeGreaterThan(0);
    const violations = files.flatMap(file => readFileSync(file, 'utf8').split('\n')
        .flatMap((line, i) => bad(line) ? [`${file}:${i + 1}`] : []));
    expect(violations).toEqual([]);
});
it('the guard matches separated commercial names and uppercase ticket shapes only', () => {
    for (const name of forbidden) { expect(brand.test(`(${name.toUpperCase()})`)).toBe(true); expect(brand.test(`prefix${name}suffix`)).toBe(false); }
    expect(workName.test(['my', 'Qw', 'arkleState'].join(''))).toBe(true);
    expect(ticket.test(['AB', '123'].join('-'))).toBe(true); expect(ticket.test('ordinary-123')).toBe(false);
    expect(ticket.test('T17 replay')).toBe(false);
});

it('ignored and untracked files are never read, including without git', () => {
    const root = mkdtempSync(join(tmpdir(), 'public-text-'));
    try {
        mkdirSync(join(root, 'packages'));
        writeFileSync(join(root, 'packages', 'visible.ts'), 'source');
        writeFileSync(join(root, 'untracked.txt'), 'untracked');
        const ignored = ['.home/.npm/_cacache', '.cache', 'node_modules', 'dist', 'test-results', 'packages/.hidden'];
        for (const folder of ignored) {
            mkdirSync(join(root, folder), { recursive: true });
            // Invalid UTF encoding would pollute the result if these files were read.
            writeFileSync(join(root, folder, 'private.txt'), Buffer.from([255]));
        }
        const tracked = () => ['packages/visible.ts', ...ignored.map(folder => `${folder}/private.txt`)];
        const reads: string[] = [];
        const read = (file: string): string => { reads.push(file); return readFileSync(file, 'utf8'); };
        expect(publicLines(root, tracked, read)).toEqual([{ file: 'packages/visible.ts', line: 'source', number: 1 }]);
        const fallback = publicLines(root, () => { throw new Error('git unavailable'); }, read);
        expect(fallback.map(entry => entry.line).sort()).toEqual(['source', 'untracked']);
        expect(reads).toEqual([join(root, 'packages/visible.ts'), join(root, 'packages/visible.ts'), join(root, 'untracked.txt')]);
    } finally { rmSync(root, { recursive: true, force: true }); }
});

// Le nom public, choisi par le propriétaire du jeu, est « Six de chaque » partout où le joueur le voit (titre de la
// page, application installée, accueil, guide, paquet), et il est distinct de tout nom du commerce de la liste : aucun
// n'y figure, et chacun en reste loin (au moins la moitié de ses lettres à changer).
const PUBLIC_NAME = 'Six de chaque';
const distance = (a: string, b: string): number => {
    let row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
        row = next;
    }
    return row[b.length]!;
};
it('the public name is « Six de chaque » wherever the player sees it, distinct from every commercial name', () => {
    const html = readFileSync('apps/web/index.html', 'utf8');
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(PUBLIC_NAME);
    expect([manifest.name, manifest.short_name]).toEqual([PUBLIC_NAME, PUBLIC_NAME]);
    expect(readFileSync('apps/web/src/screens/Home.tsx', 'utf8')).toContain(`<h1>${PUBLIC_NAME}</h1>`);
    expect(readFileSync('README.md', 'utf8').split('\n')[0]).toBe(`# ${PUBLIC_NAME}`);
    expect((JSON.parse(readFileSync('package.json', 'utf8')) as { description: string }).description.startsWith(`${PUBLIC_NAME} :`)).toBe(true);
    expect(bad(PUBLIC_NAME)).toBe(false);
    const compact = PUBLIC_NAME.toLowerCase().replace(/[^a-z]/g, '');
    for (const name of [...forbidden, ['qw', 'arkle'].join('')]) {
        const other = name.toLowerCase().replace(/[^a-z]/g, '');
        expect(compact.includes(other) || other.includes(compact), name).toBe(false);
        expect(distance(compact, other), name).toBeGreaterThanOrEqual(Math.ceil(Math.max(compact.length, other.length) / 2));
    }
});
