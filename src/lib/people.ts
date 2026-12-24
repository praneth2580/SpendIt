import type { Person, TransactionType } from '../store/types';

function normalize(value: string) {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function findPersonByName(people: Person[], name: string): Person | undefined {
  const target = normalize(name);
  if (!target) return undefined;
  return (
    people.find((p) => normalize(p.name) === target) ??
    people.find((p) => p.aliases?.some((alias) => normalize(alias) === target))
  );
}

export function personMatchesQuery(person: Person, query: string): boolean {
  const q = normalize(query);
  return [person.name, ...(person.aliases ?? [])].some((n) => normalize(n).includes(q));
}

export function parseAliases(value: string): string[] {
  const seen = new Set<string>();
  return value
    .split(',')
    .map((alias) => alias.trim().replace(/\s+/g, ' '))
    .filter((alias) => {
      const key = normalize(alias);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export function sortPeople(people: Person[]): Person[] {
  return [...people].sort((a, b) => a.name.localeCompare(b.name));
}

export function personRoleLabel(type: TransactionType): string {
  return type === 'income' ? 'Sent by' : 'Received by';
}
