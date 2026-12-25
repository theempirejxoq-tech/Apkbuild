// Builds a workspace using every supported block and prints the generated Kotlin.
const Blockly = require('blockly/core');
require('blockly/blocks');
Blockly.setLocale(require('blockly/msg/en'));
const gen = require('../app/src/main/assets/generator.js');
gen.defineBlocks(Blockly);

const block = (type, fields, inputs, extra) => Object.assign({ type, fields, inputs }, extra);
const v = b => ({ block: b });
const num = n => v(block('math_number', { NUM: n }));
const str = s => v(block('text', { TEXT: s }));
const id = i => ({ id: i });
const get = i => v(block('variables_get', { VAR: id(i) }));
const print = x => block('text_print', {}, { TEXT: x });
const seq = list => list.reduceRight((next, b) => v(Object.assign(b, next ? { next } : {})), null);
const cmp = (op, a, b) => v(block('logic_compare', { OP: op }, { A: a, B: b }));
const math = (op, a, b) => v(block('math_arithmetic', { OP: op }, { A: a, B: b }));
const items = v(block('lists_create_with', {}, { ADD0: str('a'), ADD1: str('b') }, { extraState: { itemCount: 2 } }));

const main = [
  print(str('cost $5 "ok" \\ ${x}')),
  block('variables_set', { VAR: id('n') }, { VALUE: math('POWER', num(2), num(3)) }),
  block('math_change', { VAR: id('n') }, { DELTA: num(1) }),
  print(get('n')),
  block('controls_repeat_ext', {}, { TIMES: num(2), DO: seq([print(str('r'))]) }),
  block('controls_whileUntil', { MODE: 'UNTIL' }, {
    BOOL: cmp('GTE', get('n'), num(11)),
    DO: seq([block('math_change', { VAR: id('n') }, { DELTA: num(1) })]) }),
  block('controls_for', { VAR: id('i') }, { FROM: num(3), TO: num(1), BY: num(1), DO: seq([
    block('controls_if', {}, { IF0: cmp('EQ', get('i'), num(2)), DO0: seq([block('controls_flow_statements', { FLOW: 'CONTINUE' })]) }),
    print(get('i'))]) }),
  block('controls_forEach', { VAR: id('i') }, { LIST: items, DO: seq([print(get('i'))]) }),
  print(v(block('text_join', {}, { ADD0: v(block('text_length', {}, { VALUE: str('abc') })), ADD1: v(block('lists_length', {}, { VALUE: items })) }, { extraState: { itemCount: 2 } }))),
  print(v(block('list_item', {}, { INDEX: num(2), LIST: items }))),
  print(v(block('logic_operation', { OP: 'AND' }, { A: v(block('logic_boolean', { BOOL: 'TRUE' })), B: v(block('logic_negate', {}, { BOOL: cmp('NEQ', num(1), num(1)) })) }))),
  print(v(block('math_modulo', {}, { DIVIDEND: num(10), DIVISOR: num(3) }))),
  block('procedures_callnoreturn', {}, {}, { extraState: { name: 'hello' } }),
  print(v(block('procedures_callreturn', {}, { ARG0: num(21) }, { extraState: { name: 'double', params: ['x'] } }))),
];

const ws = new Blockly.Workspace();
Blockly.serialization.workspaces.load({
  variables: [{ name: 'n', id: 'n' }, { name: 'i', id: 'i' }, { name: 'x', id: 'x' }],
  blocks: { blocks: [
    block('procedures_defnoreturn', { NAME: 'hello' }, { STACK: seq([print(str('hi'))]) }),
    block('procedures_defreturn', { NAME: 'double' }, { RETURN: math('MULTIPLY', get('x'), num(2)) },
      { extraState: { params: [{ name: 'x', id: 'x' }] } }),
    block('on_start', {}, { DO: seq(main) }),
  ] },
}, ws);
const result = gen.generate(ws);
if (result.errors.length) { console.error(result.errors); process.exit(1); }
if (!gen.generate(new Blockly.Workspace()).errors.length) { console.error('empty project accepted'); process.exit(1); }
process.stdout.write(result.code);
