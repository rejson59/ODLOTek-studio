import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
mkdirSync('tmp/tool-tabs-test', { recursive: true });
await build({ entryPoints: ['src/components/MobileStudioControls.tsx'], outfile: 'tmp/tool-tabs-test/mobile.cjs', bundle: true, platform: 'node', format: 'cjs', external: ['react', 'react-dom'] });
const { MobileEditorDock } = createRequire(import.meta.url)('../tmp/tool-tabs-test/mobile.cjs');
test('narzędzia mobilne: osobne przyciski Tekst i Głos kierują do osobnych paneli', () => {
  for (const activeTab of ['text', 'voice']) {
    const selected = [];
    const tree = MobileEditorDock({ activeTab, panelOpen: true, moreOpen: false, storyboardOpen: false, onTab: id => selected.push(id), onScenes() {}, onMore() {} });
    const buttons = tree.props.children[0];
    assert.equal(buttons.length, 6);
    for (const [label, id] of [['Tekst', 'text'], ['Głos', 'voice']]) {
      const button = buttons.find(b => b.props['aria-label'] === label);
      assert.ok(button);
      assert.equal(button.props['aria-pressed'], activeTab === id);
      button.props.onClick();
    }
    assert.deepEqual(selected, ['text', 'voice']);
    assert.doesNotMatch(renderToStaticMarkup(tree), /Tekst i głos/);
  }
});
test('inspektor: edycja napisu, menu i paleta otwierają panel tekstu', () => {
  const studio = readFileSync('src/components/StudioTab.tsx', 'utf8');
  assert.match(studio, /element === 'text' \? 'text'/);
  assert.match(studio, /label: 'Tekst'.*openTab\('text'\)/);
  assert.match(studio, /case 'view.tab.text': setInspectorTab\('text'\)/);
  assert.match(studio, /inspectorTab === 'text' && <>/);
  assert.match(studio, /inspectorTab === 'voice' && <>/);
  assert.doesNotMatch(studio, /Tekst i głos|Głos i tekst/);
});
