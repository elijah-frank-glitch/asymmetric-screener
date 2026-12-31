// Une una segunda frase ("solo con ROIC mayor a 15") a una idea ya abierta.
// Al refinar manda lo último que se dijo: la condición nueva reemplaza a la anterior sobre el mismo dato.
const clashes = (a, b) => {
  if (a.kind === "metric" && b.kind === "metric") return a.id === b.id && (a.op === b.op || a.op === "between" || b.op === "between");
  return (a.kind === "place" || a.kind === "exchange") && a.kind === b.kind && !a.neg && !b.neg;
};
const alike = (a, b) => a.kind === b.kind && !!a.neg === !!b.neg && (a.key === b.key || (a.kind !== "metric" && a.label === b.label));
export function refine(idea, extra) {
  const added = [], replaced = [];
  let criteria = [...idea.criteria];
  for (const c of extra.criteria) {
    if (criteria.some((x) => alike(x, c))) continue;
    replaced.push(...criteria.filter((x) => clashes(x, c)));
    criteria = [...criteria.filter((x) => !clashes(x, c)), c]; added.push(c);
  }
  const similar = extra.similar ?? idea.similar;
  return { idea: { ...idea, criteria, similar }, added, replaced, changed: added.length > 0 || similar !== idea.similar };
}
