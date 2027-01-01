/** Nothing is bought through "Your list", so none of its words may suggest it is. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const FILES = [
  'materialList.ts',
  'useMaterialList.ts',
  'MaterialListPage.tsx',
  'ListItemCard.tsx',
  'AskShopsSheet.tsx',
];

/** Text a person could read: strings and what is written between tags. */
function words(file: string): string[] {
  const path = new URL(file, import.meta.url);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) return;
    if (
      ts.isStringLiteralLike(node) ||
      ts.isJsxText(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      found.push(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, readFileSync(path, 'utf8'), ts.ScriptTarget.ES2022, true));
  return found;
}

test('the list never says order, buy, basket, cart or checkout', () => {
  for (const file of FILES) {
    const found = words(file);
    assert.ok(found.length > 0, file);
    assert.deepEqual(
      found.filter((each) => /\b(orders?|buy|bought|basket|cart|checkout)\b/i.test(each)),
      [],
      file,
    );
  }
});
