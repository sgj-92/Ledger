import type { HomeItem } from '../home';
import { cleanShop, groupByShop, isGrouped, joinNames, listSummary, memoryDoc, notifyEntry, notifyPeople, shopForNew, shopKey, shopOf, shopPatch, shopsOf, startPick } from '../homeShops';

const item = (id: string, text: string, order: number, shop?: string | null): HomeItem => ({ id, text, order, done: false, ...(shop !== undefined ? { shop } : {}) });

describe('shopKey', () => {
  it('keeps lower-case letters and digits, the first 40', () => {
    expect(shopKey('Semi-skimmed Milk (2L)')).toBe('semiskimmedmilk2l');
    expect(shopKey('  BREAD ')).toBe('bread');
    expect(shopKey('x'.repeat(50))).toHaveLength(40);
  });
  it('is empty when there is nothing to key on', () => {
    expect(shopKey('—— !!')).toBe('');
    expect(shopKey('Café crème')).toBe('cafcrme');
  });
});

describe('shops', () => {
  it('cleans a typed shop and reads an item’s', () => {
    expect(cleanShop('  Marks   &  Spencer ')).toBe('Marks & Spencer');
    expect(cleanShop('a'.repeat(60))).toHaveLength(40);
    expect(shopOf({ shop: '  ' })).toBeNull();
    expect(shopOf({ shop: null })).toBeNull();
    expect(shopOf({})).toBeNull();
    expect(shopOf({ shop: 'Tesco' })).toBe('Tesco');
  });
  it('lists each shop once, first spelling seen, A–Z', () => {
    const items = [item('a', 'Milk', 1, 'tesco'), item('b', 'Bread', 2, 'Aldi'), item('c', 'Eggs', 3, null)];
    expect(shopsOf(items, [{ shop: 'Tesco' }, { shop: 'Butcher' }])).toEqual(['Aldi', 'Butcher', 'tesco']);
    expect(shopsOf([], [])).toEqual([]);
  });
});

describe('groupByShop', () => {
  it('is one "Any shop" group when nothing has a shop', () => {
    const g = groupByShop([item('a', 'Milk', 1), item('b', 'Bread', 2)]);
    expect(g).toHaveLength(1);
    expect(g[0].shop).toBeNull();
    expect(isGrouped(g)).toBe(false);
  });
  it('groups A–Z, case-insensitively, keeping the order given, with Any shop last', () => {
    const g = groupByShop([item('a', 'Milk', 1, 'Tesco'), item('b', 'Bread', 2), item('c', 'Steak', 3, 'Butcher'), item('d', 'Eggs', 4, 'tesco')]);
    expect(g.map((x) => x.shop)).toEqual(['Butcher', 'Tesco', null]);
    expect(g[1].items.map((x) => x.id)).toEqual(['a', 'd']);
    expect(isGrouped(g)).toBe(true);
  });
  it('leaves out Any shop when every item has one', () => {
    expect(groupByShop([item('a', 'Milk', 1, 'Tesco')]).map((x) => x.shop)).toEqual(['Tesco']);
  });
});

describe('memory', () => {
  it('gives a new item the shop remembered for its name', () => {
    const mem = [{ id: 'milk', text: 'Milk', shop: 'Tesco' }, { id: 'bread', text: 'Bread', shop: ' ' }];
    expect(shopForNew('MILK', mem)).toBe('Tesco');
    expect(shopForNew('Bread', mem)).toBeNull();
    expect(shopForNew('Eggs', mem)).toBeNull();
    expect(shopForNew('!!', mem)).toBeNull();
  });
  it('writes only the fields the rules allow', () => {
    expect(shopPatch(null, 'shaun', 'now')).toEqual({ shop: null, updatedByUid: 'shaun', updatedAt: 'now' });
    const m = memoryDoc('y'.repeat(250), ' Tesco ', 'shaun', 'now');
    expect(Object.keys(m).sort()).toEqual(['shop', 'text', 'updatedAt', 'updatedByUid']);
    expect(m).toMatchObject({ shop: 'Tesco', updatedByUid: 'shaun', updatedAt: 'now' });
    expect(String(m.text)).toHaveLength(200);
  });
});

describe('Let people know', () => {
  const it3 = (text: string, shop?: string | null, done = false) => ({ text, shop, done });
  test('listSummary: what is left, by shop, Any shop last, as the server says it', () => {
    expect(listSummary([it3('Milk', 'Aldi'), it3('Eggs', 'aldi'), it3('Bread', 'Tesco'), it3('Foil'), it3('Done', 'Aldi', true)]).text).toBe('4 to buy · Aldi 2, Tesco 1, Any shop 1');
    expect(listSummary([it3('Milk'), it3('Foil')]).text).toBe('2 to buy');
    expect(listSummary([it3('Milk', null, true)])).toEqual({ left: 0, text: 'Nothing left to buy' });
    expect(listSummary([it3('a', 'B'), it3('b', 'A'), it3('c', 'C'), it3('d', 'D'), it3('e', 'E')]).text).toBe('5 to buy · A 1, B 1, C 1, D 1');
  });
  test('notifyPeople: others at Home who can see the list', () => {
    const ms = [
      { uid: 'me', role: 'admin', status: 'active', displayName: 'Shaun' },
      { uid: 'abi', role: 'admin', status: 'active', displayName: 'Abi' },
      { uid: 'magda', role: 'member', status: 'active', displayName: 'Magda' },
      { uid: 'ex', role: 'member', status: 'removed', displayName: 'Ex' },
    ];
    expect(notifyPeople(ms, { visibility: 'home' }, 'me').map((p) => p.uid)).toEqual(['abi', 'magda']);
    expect(notifyPeople(ms, { visibility: 'private', participants: ['me'] }, 'me').map((p) => p.uid)).toEqual(['abi']);
    expect(notifyPeople(ms, { visibility: 'home' }, 'magda').map((p) => p.name)).toEqual(['Shaun', 'Abi']);
  });
  test('startPick: the last choice of those still offered; everyone the first time', () => {
    expect(startPick(['abi', 'magda'], null)).toEqual(['abi', 'magda']);
    expect(startPick(['abi', 'magda'], ['magda', 'gone'])).toEqual(['magda']);
  });
  test('joinNames and notifyEntry', () => {
    expect(joinNames(['Abi'])).toBe('Abi');
    expect(joinNames(['Abi', 'Shaun'])).toBe('Abi and Shaun');
    expect(joinNames(['Abi', 'Magda', 'Shaun'])).toBe('Abi, Magda and Shaun');
    expect(notifyEntry(['abi'], '  Out of   milk ')).toEqual({ text: 'Out of milk', metadata: { kind: 'list_notify', notify: ['abi'], note: true } });
    expect(notifyEntry(['abi'], '')).toEqual({ text: 'Updated the list', metadata: { kind: 'list_notify', notify: ['abi'], note: false } });
  });
});
