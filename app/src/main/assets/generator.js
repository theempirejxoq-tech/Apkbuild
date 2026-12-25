// Blocks -> Kotlin. Values are dynamic (Any?) so any block combination type-checks.
(function (root) {
  const RUNTIME = `
fun num(v: Any?): Double = when (v) { is Number -> v.toDouble(); is Boolean -> if (v) 1.0 else 0.0; else -> v?.toString()?.toDoubleOrNull() ?: 0.0 }
fun txt(v: Any?): String = if (v is Double && v % 1.0 == 0.0 && kotlin.math.abs(v) < 1e15) v.toLong().toString() else if (v is List<*>) v.joinToString(", ") { txt(it) } else v?.toString() ?: ""
fun truth(v: Any?): Boolean = v == true
fun same(a: Any?, b: Any?): Boolean = if (a is Number && b is Number) a.toDouble() == b.toDouble() else a == b
fun list(v: Any?): List<Any?> = v as? List<Any?> ?: emptyList()
fun item(v: Any?, i: Any?): Any? = list(v).getOrNull(num(i).toInt() - 1)
fun range(from: Any?, to: Any?, by: Any?): Sequence<Double> {
    val a = num(from); val b = num(to); val s = kotlin.math.abs(num(by))
    if (s == 0.0) return emptySequence()
    return if (a <= b) generateSequence(a) { (it + s).takeIf { n -> n <= b } } else generateSequence(a) { (it - s).takeIf { n -> n >= b } }
}`;

  function quote(s) {
    return '"' + String(s).replace(/[\\"$\x00-\x1f\u2028\u2029]/g, c =>
      c === '\\' || c === '"' || c === '$' ? '\\' + c : '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '"';
  }

  function generate(workspace) {
    const errors = [];
    const vars = new Map();
    workspace.getAllVariables().forEach((v, i) => vars.set(v.getId(), 'v' + i + '_' + v.name.replace(/[^A-Za-z0-9]/g, '')));
    const tops = workspace.getTopBlocks(true).filter(b => b.isEnabled());
    const defs = tops.filter(b => b.type.startsWith('procedures_def'));
    const funs = new Map();
    defs.forEach((d, i) => funs.set(d.getFieldValue('NAME').toLowerCase(), 'f' + i));
    let loops = 0, current = null;

    const fail = msg => { errors.push(msg); return 'null'; };
    const pad = s => s.split('\n').filter(x => x).map(x => '    ' + x + '\n').join('');
    const variable = b => vars.get(b.getFieldValue('VAR'));

    function value(block, name) {
      const b = block.getInputTargetBlock(name);
      if (!b || !b.isEnabled()) return fail('A "' + block.type + '" block has an empty slot.');
      return expr(b);
    }

    function many(b, prefix) {
      const out = [];
      for (let i = 0; b.getInput(prefix + i); i++) out.push(value(b, prefix + i));
      return out;
    }

    function call(b) {
      const name = funs.get(b.getProcedureCall().toLowerCase());
      if (!name) return fail('Function "' + b.getProcedureCall() + '" has no enabled definition.');
      return name + '(' + many(b, 'ARG').join(', ') + ')';
    }

    function expr(b) {
      const v = n => value(b, n);
      const op = () => b.getFieldValue('OP');
      switch (b.type) {
        case 'math_number': {
          const n = Number(b.getFieldValue('NUM'));
          return Number.isFinite(n) ? '(' + (Number.isInteger(n) ? n.toFixed(1) : String(n)) + ')' : fail('Number is not finite.');
        }
        case 'text': return quote(b.getFieldValue('TEXT'));
        case 'logic_boolean': return b.getFieldValue('BOOL') === 'TRUE' ? 'true' : 'false';
        case 'logic_negate': return '(!truth(' + v('BOOL') + '))';
        case 'logic_operation': return '(truth(' + v('A') + ') ' + (op() === 'AND' ? '&&' : '||') + ' truth(' + v('B') + '))';
        case 'logic_compare': {
          if (op() === 'EQ') return 'same(' + v('A') + ', ' + v('B') + ')';
          if (op() === 'NEQ') return '(!same(' + v('A') + ', ' + v('B') + '))';
          return '(num(' + v('A') + ') ' + { LT: '<', LTE: '<=', GT: '>', GTE: '>=' }[op()] + ' num(' + v('B') + '))';
        }
        case 'math_arithmetic': {
          if (op() === 'POWER') return 'Math.pow(num(' + v('A') + '), num(' + v('B') + '))';
          return '(num(' + v('A') + ') ' + { ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/' }[op()] + ' num(' + v('B') + '))';
        }
        case 'math_modulo': return '(num(' + v('DIVIDEND') + ') % num(' + v('DIVISOR') + '))';
        case 'variables_get': return variable(b);
        case 'text_join': return 'listOf<Any?>(' + many(b, 'ADD').join(', ') + ').joinToString("") { txt(it) }';
        case 'text_length': return 'txt(' + v('VALUE') + ').length.toDouble()';
        case 'lists_create_with': return 'listOf<Any?>(' + many(b, 'ADD').join(', ') + ')';
        case 'lists_length': return 'list(' + v('VALUE') + ').size.toDouble()';
        case 'list_item': return 'item(' + v('LIST') + ', ' + v('INDEX') + ')';
        case 'procedures_callreturn': return call(b);
        default: return fail('Unsupported block: ' + b.type);
      }
    }

    function chain(b) {
      let out = '';
      for (; b; b = b.getNextBlock()) if (b.isEnabled()) out += statement(b) + '\n';
      return out;
    }
    const body = (b, name) => pad(chain(b.getInputTargetBlock(name)));
    function loop(b) { loops++; const out = body(b, 'DO'); loops--; return out; }

    function statement(b) {
      const v = n => value(b, n);
      switch (b.type) {
        case 'text_print': return 'println(txt(' + v('TEXT') + '))';
        case 'variables_set': return variable(b) + ' = ' + v('VALUE');
        case 'math_change': return variable(b) + ' = num(' + variable(b) + ') + num(' + v('DELTA') + ')';
        case 'controls_if': {
          let out = '';
          for (let i = 0; b.getInput('IF' + i); i++) out += (i ? ' else ' : '') + 'if (truth(' + v('IF' + i) + ')) {\n' + body(b, 'DO' + i) + '}';
          if (b.getInput('ELSE')) out += ' else {\n' + body(b, 'ELSE') + '}';
          return out;
        }
        case 'controls_repeat_ext': return 'for (unused in 0 until num(' + v('TIMES') + ').toInt()) {\n' + loop(b) + '}';
        case 'controls_whileUntil':
          return 'while (' + (b.getFieldValue('MODE') === 'UNTIL' ? '!' : '') + 'truth(' + v('BOOL') + ')) {\n' + loop(b) + '}';
        case 'controls_for':
          return 'for (n in range(' + v('FROM') + ', ' + v('TO') + ', ' + v('BY') + ')) {\n    ' + variable(b) + ' = n\n' + loop(b) + '}';
        case 'controls_forEach':
          return 'for (e in list(' + v('LIST') + ')) {\n    ' + variable(b) + ' = e\n' + loop(b) + '}';
        case 'controls_flow_statements':
          if (!loops) return fail('"break" and "continue" must be inside a loop.');
          return b.getFieldValue('FLOW') === 'BREAK' ? 'break' : 'continue';
        case 'procedures_callnoreturn': return call(b);
        case 'procedures_ifreturn': {
          if (!current) return fail('"if return" must be inside a function.');
          const result = current.type === 'procedures_defreturn' ? ' ' + v('VALUE') : ' null';
          return 'if (truth(' + v('CONDITION') + ')) return' + result;
        }
        default: return fail('Unsupported block: ' + b.type);
      }
    }

    let code = '';
    for (const [id, name] of vars) code += 'var ' + name + ': Any? = 0.0\n';
    defs.forEach((d, i) => {
      current = d;
      const params = d.getVarModels();
      code += '\nfun f' + i + '(' + params.map((p, j) => 'a' + j + ': Any?').join(', ') + '): Any? {\n';
      // Parameters are local and shadow global variables of the same name.
      params.forEach((p, j) => code += '    var ' + vars.get(p.getId()) + ': Any? = a' + j + '\n');
      code += body(d, 'STACK');
      code += '    return ' + (d.type === 'procedures_defreturn' ? value(d, 'RETURN') : 'null') + '\n}\n';
      current = null;
    });
    const starts = tops.filter(b => b.type === 'on_start');
    code += '\nfun main() {\n' + starts.map(s => pad('run {\n' + body(s, 'DO') + '}')).join('') + '}\n';
    tops.filter(b => b.type !== 'on_start' && !b.type.startsWith('procedures_def'))
      .forEach(b => errors.push('A "' + b.type + '" block is not attached to an event or function.'));
    if (!starts.length) errors.push('Add a "when app starts" block.');
    return { code: code + RUNTIME + '\n', errors: errors };
  }

  function defineBlocks(Blockly) {
    Blockly.common.defineBlocksWithJsonArray([
      { type: 'on_start', message0: 'when app starts %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], colour: 45 },
      { type: 'list_item', message0: 'item %1 of list %2', args0: [{ type: 'input_value', name: 'INDEX' }, { type: 'input_value', name: 'LIST' }], inputsInline: true, output: null, colour: 260 },
    ]);
  }

  const api = { generate: generate, defineBlocks: defineBlocks };
  if (typeof module !== 'undefined') module.exports = api; else root.ApkGenerator = api;
})(this);
