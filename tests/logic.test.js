const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('// === LÓGICA PURA: INÍCIO ===');
const end = html.indexOf('// === LÓGICA PURA: FIM ===');
assert(start >= 0 && end > start, 'marcadores da lógica pura');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(html.slice(start, end) + `
;globalThis.api={BOARD,normalizeState,joinGame,startGame,applyRoll,buyPending,declinePending,endTurn,
buildHouse,sellHouse,mortgageProperty,redeemProperty,proposeTrade,acceptTrade,refuseTrade,cancelTrade,
rentFor,payDebt,prop,playerByUid,resetGame};`, ctx);
const a = ctx.api;
let s = a.joinGame(null, 'u1', '  Caio <b> ');
s = a.joinGame(s, 'u2', 'Ana');
assert.equal(s.players.length, 2);
assert.equal(s.players[0].name, 'Caio <b>'); // a UI usa textContent
s = a.startGame(s, 'u1');
assert.throws(() => a.joinGame(s, 'u3', 'Tarde'), /assistir/);

// Compra e turno
s = a.applyRoll(s, 'u1', 1, 1, 0); // Olinda (2), sem regra de duplos
assert.equal(s.pendingBuy, 2);
s = a.buyPending(s, 'u1');
assert.equal(a.prop(s,2).ownerUid, 'u1');
s = a.endTurn(s, 'u1');
assert.equal(s.current, 1);

// Aluguel dobrado com grupo completo e escala de casas
s.properties['1'] = {ownerUid:'u1',houses:0,mortgaged:false};
assert.equal(a.rentFor(s,2), 16);
s.properties['2'].houses = 1;
assert.equal(a.rentFor(s,2), 32);
s.properties['2'].houses = 5;
assert.equal(a.rentFor(s,2), 320);
s.properties['1'].houses = 0; s.properties['2'].houses = 0;

// Construção uniforme, venda, hipoteca e resgate (vez de u1)
s.current = 0; s.phase = 'end'; s.players[0].money = 1000;
s = a.buildHouse(s,'u1',1);
assert.throws(() => a.buildHouse(s,'u1',1), /uniforme/);
s = a.buildHouse(s,'u1',2);
assert.throws(() => a.mortgageProperty(s,'u1',1), /construções/);
s = a.sellHouse(s,'u1',1); s = a.sellHouse(s,'u1',2);
s = a.mortgageProperty(s,'u1',1);
assert.equal(a.rentFor(s,1), 0);
const before = s.players[0].money;
s = a.redeemProperty(s,'u1',1);
assert.equal(before - s.players[0].money, 33); // ceil(30 * 1.1)

// Troca válida e revalidação
s.properties['8'] = {ownerUid:'u2',houses:0,mortgaged:false};
s = a.proposeTrade(s,'u1',{toUid:'u2',offerProps:[1],requestProps:[8],offerMoney:10,requestMoney:0});
s.properties['8'].ownerUid = 'u1';
assert.throws(() => a.acceptTrade(s,'u2'), /mudou de dono/);
s.properties['8'].ownerUid = 'u2';
s = a.acceptTrade(s,'u2');
assert.equal(a.prop(s,1).ownerUid,'u2');
assert.equal(a.prop(s,8).ownerUid,'u1');

// Passar pelo início
s.current=0; s.phase='roll'; s.players[0].pos=22; s.players[0].money=500;
s = a.applyRoll(s,'u1',1,1,0); // 22 -> 0
assert.equal(s.players[0].pos,0);
assert.equal(s.players[0].money,700);

// Dívida liquida casas/hipoteca antes de falir
let d = a.joinGame(null,'a','A'); d=a.joinGame(d,'b','B'); d=a.startGame(d,'a');
d.properties['1']={ownerUid:'a',houses:1,mortgaged:false};
d.properties['2']={ownerUid:'a',houses:1,mortgaged:false};
d.players[0].money=0;
assert.equal(a.payDebt(d,d.players[0],30,'b','teste'), true);
assert.equal(d.players[0].bankrupt,false);

// Falência para credor transfere bens e declara vencedor
assert.equal(a.payDebt(d,d.players[0],10000,'b','teste'), false);
assert.equal(d.players[0].bankrupt,true);
assert.equal(a.prop(d,1).ownerUid,'b');
assert.equal(d.status,'finished'); assert.equal(d.winnerUid,'b');
d=a.resetGame(d,'b'); assert.equal(d.status,'lobby');

// Falência para banco libera ruas
let e=a.joinGame(null,'a','A'); e=a.joinGame(e,'b','B'); e=a.joinGame(e,'c','C'); e=a.startGame(e,'a');
e.properties['1']={ownerUid:'a',houses:0,mortgaged:false}; e.players[0].money=0;
a.payDebt(e,e.players[0],9999,null,'imposto');
assert.equal(a.prop(e,1).ownerUid,null);

// Normalização de nós omitidos pelo Realtime Database
const n=a.normalizeState({version:1,status:'lobby',players:{0:{uid:'x',name:'X'}},current:0,phase:'roll'});
assert.deepEqual(JSON.parse(JSON.stringify(n.properties)),{});
assert.equal(n.pendingBuy,null);
assert.equal(a.BOARD.length,24);
console.log('OK: testes da lógica pura passaram');
