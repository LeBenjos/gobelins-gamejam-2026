import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import prettier from 'prettier';
import ts from 'typescript';

const SOURCE_DIRECTORY = join('src', 'experiences');
const PATH_SEPARATOR = ' / ';
const NUMBER_TOLERANCE = 1e-5;
const DEGREE_DIGITS = 4;
const DEG_TO_RAD = Math.PI / 180;

const listSourceFiles = (directory) =>
    readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) return listSourceFiles(path);
        return path.endsWith('.ts') ? [path] : [];
    });

const unwrap = (node) => {
    if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) {
        return unwrap(node.expression);
    }
    return node;
};

const getCalleeName = (call) => {
    const callee = call.expression;
    if (ts.isIdentifier(callee)) return callee.text;
    if (ts.isPropertyAccessExpression(callee)) return callee.name.text;
    return null;
};

const readNumber = (node) => {
    if (ts.isNumericLiteral(node)) return Number(node.text.replaceAll('_', ''));
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) {
        const operand = unwrap(node.operand);
        if (ts.isNumericLiteral(operand)) return -Number(operand.text.replaceAll('_', ''));
    }
    return null;
};

const getLiteral = (expression) => {
    const node = unwrap(expression);
    if (ts.isStringLiteral(node)) return { node, kind: 'string', value: node.text };
    if (node.kind === ts.SyntaxKind.TrueKeyword) return { node, kind: 'boolean', value: true };
    if (node.kind === ts.SyntaxKind.FalseKeyword) return { node, kind: 'boolean', value: false };
    if (ts.isNumericLiteral(node) && /^0x/i.test(node.getText()))
        return { node, kind: 'hex', value: Number(node.text) };
    const number = readNumber(node);
    if (number !== null) return { node, kind: 'number', value: number };
    const isWrapper = ts.isCallExpression(node) || ts.isNewExpression(node);
    if (!isWrapper || node.arguments?.length !== 1) return null;
    const name = ts.isNewExpression(node) ? node.expression.getText() : getCalleeName(node);
    const argument = unwrap(node.arguments[0]);
    if (name === 'degToRad') {
        const degrees = readNumber(argument);
        return degrees === null ? null : { node: argument, kind: 'degrees', value: degrees };
    }
    if (name === 'Color' || name === 'color' || name === 'uniform') return getLiteral(argument);
    return null;
};

const getPropertyName = (name) => {
    if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
    if (!ts.isComputedPropertyName(name)) return null;
    const expression = unwrap(name.expression);
    if (ts.isStringLiteral(expression)) return expression.text;
    if (ts.isPropertyAccessExpression(expression)) return expression.name.text;
    return null;
};

const getDeclarationName = (node) => {
    const isDeclaration = ts.isPropertyAssignment(node) || ts.isPropertyDeclaration(node);
    if (!isDeclaration || !node.initializer) return null;
    return getPropertyName(node.name);
};

const parseSourceFile = (path) => {
    const text = readFileSync(path, 'utf8');
    const sourceFile = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
    const titles = new Set();
    const sites = [];
    const visit = (node, ancestors) => {
        if (ts.isStringLiteral(node)) titles.add(node.text);
        const name = getDeclarationName(node);
        const literal = name === null ? null : getLiteral(node.initializer);
        if (literal) {
            const { line } = sourceFile.getLineAndCharacterOfPosition(literal.node.getStart());
            sites.push({ ...literal, name, ancestors, path, line: line + 1 });
        }
        const childAncestors = name === null ? ancestors : [...ancestors, name];
        ts.forEachChild(node, (child) => visit(child, childAncestors));
    };
    visit(sourceFile, []);
    return { path, text, titles, sites };
};

const toUpperSnake = (label) => label.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();

const getExactNames = (names) =>
    new Set(names.flatMap((name) => [name, `_DEFAULT_${toUpperSnake(name)}`, `_${toUpperSnake(name)}`]));

const getNameSuffixes = (names) => names.map((name) => `_${toUpperSnake(name)}`);

const isSameNumber = (a, b) => Math.abs(a - b) <= NUMBER_TOLERANCE * Math.max(1, Math.abs(b));

const isHexColor = (value) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

const matches = (site, value) => {
    if (site.kind === 'hex' && isHexColor(value)) return site.value === parseInt(value.slice(1), 16);
    if (site.kind === 'hex' || site.kind === 'number')
        return typeof value === 'number' && isSameNumber(site.value, value);
    if (site.kind === 'degrees') return typeof value === 'number' && isSameNumber(site.value * DEG_TO_RAD, value);
    return site.value === value;
};

const formatValue = (site, value) => {
    if (site.kind === 'hex' && isHexColor(value)) return `0x${value.slice(1).toLowerCase()}`;
    if (site.kind === 'hex' && typeof value === 'number') return `0x${Math.round(value).toString(16)}`;
    if (site.kind === 'number' && typeof value === 'number') return String(value);
    if (site.kind === 'degrees' && typeof value === 'number') {
        return String(Number((value / DEG_TO_RAD).toFixed(DEGREE_DIGITS)));
    }
    if (site.kind === 'string' && typeof value === 'string') return `'${value.replaceAll("'", "\\'")}'`;
    if (site.kind === 'boolean' && typeof value === 'boolean') return String(value);
    return null;
};

const getTitleScore = (file, site, titles) =>
    titles.reduce((score, title, depth) => {
        const fileScore = file.titles.has(title) ? 2 ** depth : 0;
        const ancestorScore = site.ancestors.includes(title) ? 2 ** depth : 0;
        return score + fileScore + ancestorScore;
    }, 0);

const getCandidates = (files, titles, from, isNamed) =>
    files.flatMap((file) =>
        file.sites
            .filter((site) => isNamed(site.name) && matches(site, from))
            .map((site) => ({ site, score: getTitleScore(file, site, titles) }))
    );

const findSite = (files, titles, names, from) => {
    const exactNames = getExactNames(names);
    const suffixes = getNameSuffixes(names);
    const exactCandidates = getCandidates(files, titles, from, (name) => exactNames.has(name));
    const candidates =
        exactCandidates.length > 0
            ? exactCandidates
            : getCandidates(files, titles, from, (name) => suffixes.some((suffix) => name.endsWith(suffix)));
    if (candidates.length === 0) {
        return { reason: `no declaration named ${names.join(' or ')} equal to ${JSON.stringify(from)}` };
    }
    const bestScore = Math.max(...candidates.map(({ score }) => score));
    const best = candidates.filter(({ score }) => score === bestScore);
    if (best.length > 1) {
        const places = best.map(({ site }) => `${relative('.', site.path)}:${site.line}`).join(', ');
        return { reason: `several declarations match: ${places}` };
    }
    return { site: best[0].site };
};

const planEdits = (files, values) => {
    const edits = [];
    const skipped = [];
    for (const [path, labels] of Object.entries(values)) {
        const titles = path.split(PATH_SEPARATOR);
        for (const [label, { from, to, key }] of Object.entries(labels)) {
            const name = `${path}${PATH_SEPARATOR}${label}`;
            const { site, reason } = findSite(files, titles, key ? [label, key] : [label], from);
            const text = site ? formatValue(site, to) : null;
            const sameSite = edits.find((edit) => edit.site === site);
            if (!site) skipped.push({ name, reason });
            else if (text === null) skipped.push({ name, reason: `cannot write ${JSON.stringify(to)} there` });
            else if (sameSite && sameSite.text !== text)
                skipped.push({ name, reason: `conflicts with ${sameSite.name}` });
            else if (!sameSite && !matches(site, to)) edits.push({ name, site, text });
        }
    }
    return { edits, skipped };
};

const applyEdits = async (files, edits) => {
    for (const file of files) {
        const fileEdits = edits
            .filter(({ site }) => site.path === file.path)
            .sort((a, b) => b.site.node.getStart() - a.site.node.getStart());
        if (fileEdits.length === 0) continue;
        let text = file.text;
        for (const { site, text: value } of fileEdits) {
            text = text.slice(0, site.node.getStart()) + value + text.slice(site.node.getEnd());
        }
        const options = await prettier.resolveConfig(file.path);
        writeFileSync(file.path, await prettier.format(text, { ...options, filepath: file.path }));
    }
};

const valuesPath = process.argv[2];
if (!valuesPath) throw new Error('[apply-debug-values]: usage: npm run debug-values:apply -- <debug-values.json>');
const values = JSON.parse(readFileSync(valuesPath, 'utf8'));
const files = listSourceFiles(SOURCE_DIRECTORY).map(parseSourceFile);
const { edits, skipped } = planEdits(files, values);
await applyEdits(files, edits);

console.log(`Written: ${edits.length}`);
for (const { name, site, text } of edits) {
    console.log(`  ${relative('.', site.path)}:${site.line}  ${site.node.getText()} → ${text}  (${name})`);
}
if (skipped.length > 0) {
    console.log(`Not written, set by hand: ${skipped.length}`);
    for (const { name, reason } of skipped) console.log(`  ${name}: ${reason}`);
    process.exitCode = 1;
}
