import type { Group, Person, Zone } from "@prisma/client";

// Straffpoäng – lägre totalpoäng är bättre. Gäller upprepning från förra
// rotationen; längre bak i historiken väger det mindre (se recencyFactor).
const ZONE_PENALTY = 100; // samma zon igen
const NEIGHBOR_PENALTY = 60; // samma person framför sig igen
const BENCH_PENALTY = 100; // utanför rotationen igen

// Förra rotationen väger fullt, rotationen innan 2/3, sedan 1/3 osv.
function recencyFactor(age: number) {
  return Math.max(1, 3 - age) / 3;
}

type ZoneRef = Pick<Zone, "id" | "name" | "orderIndex">;
type PersonRef = Pick<Person, "id" | "name">;

export type PreviousRotation = {
  assignments: Array<{
    personId: string;
    zoneIndex: number;
    zone: Pick<Zone, "id" | "name">;
  }>;
  // Personer som var med på skiftet men stod utanför rotationen.
  benchedPersonIds?: string[];
};

export type GeneratedAssignment = {
  personId: string;
  zoneId: string;
  zoneIndex: number;
  personName: string;
  zoneName: string;
  repeatedZone: boolean;
  repeatedFrontNeighbor: boolean;
};

export type GeneratedRotation = {
  score: number;
  assignments: GeneratedAssignment[];
  // Personer som står utanför, och hur många av de senaste rotationerna de redan stått utanför i.
  benched: Array<{ personId: string; personName: string; previousBenchCount: number }>;
};

// Upprepningsvikter per person: nyckel → vikt (1 = förra rotationen).
type History = {
  zoneKeysByPerson: Map<string, Map<string, number>>;
  frontNeighborsByPerson: Map<string, Map<string, number>>;
  benchWeightByPerson: Map<string, number>;
  benchCountByPerson: Map<string, number>;
};

function shuffle<T>(items: T[]) {
  const clone = [...items];

  for (let i = clone.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [clone[i], clone[j]] = [clone[j], clone[i]];
  }

  return clone;
}

// En zon känns igen både på id och på namn. Tillfälliga zoner (t.ex. en extra
// "Tredjeman") får nytt id varje gång men räknas då som samma zon som en
// vanlig zon med samma namn.
function zoneKeys(zone: Pick<Zone, "id" | "name">) {
  return [`id:${zone.id}`, `name:${zone.name.trim().toLocaleLowerCase("sv-SE")}`];
}

// Sparar den högsta vikten (den senaste förekomsten) för varje värde.
function addTo(map: Map<string, Map<string, number>>, personId: string, value: string, weight: number) {
  let weights = map.get(personId);
  if (!weights) {
    weights = new Map();
    map.set(personId, weights);
  }
  weights.set(value, Math.max(weights.get(value) ?? 0, weight));
}

function buildHistory(previousRotations: PreviousRotation[]): History {
  const history: History = {
    zoneKeysByPerson: new Map(),
    frontNeighborsByPerson: new Map(),
    benchWeightByPerson: new Map(),
    benchCountByPerson: new Map()
  };

  // previousRotations är sorterade med den senaste först.
  previousRotations.forEach((previous, age) => {
    const weight = recencyFactor(age);
    const ordered = [...previous.assignments].sort((a, b) => a.zoneIndex - b.zoneIndex);

    ordered.forEach((assignment, index) => {
      for (const key of zoneKeys(assignment.zone)) {
        addTo(history.zoneKeysByPerson, assignment.personId, key, weight);
      }

      if (ordered.length > 1) {
        const front = index === 0 ? ordered[ordered.length - 1] : ordered[index - 1];
        addTo(history.frontNeighborsByPerson, assignment.personId, front.personId, weight);
      }
    });

    for (const personId of new Set(previous.benchedPersonIds ?? [])) {
      history.benchWeightByPerson.set(personId, (history.benchWeightByPerson.get(personId) ?? 0) + weight);
      history.benchCountByPerson.set(personId, (history.benchCountByPerson.get(personId) ?? 0) + 1);
    }
  });

  return history;
}

function zoneRepeatWeight(history: History, personId: string, zone: ZoneRef) {
  const weights = history.zoneKeysByPerson.get(personId);
  return weights ? Math.max(0, ...zoneKeys(zone).map((key) => weights.get(key) ?? 0)) : 0;
}

function frontOf(order: PersonRef[], index: number, zoneCount: number) {
  return index === 0 ? order[zoneCount - 1] : order[index - 1];
}

function neighborRepeatWeight(history: History, order: PersonRef[], index: number, zoneCount: number) {
  if (zoneCount < 2) return 0;
  return history.frontNeighborsByPerson.get(order[index].id)?.get(frontOf(order, index, zoneCount).id) ?? 0;
}

// `order` innehåller alla personer: de första `zones.length` står i zonerna i
// ordning, resten står utanför rotationen.
function scoreOrder(order: PersonRef[], zones: ZoneRef[], history: History) {
  let score = 0;

  for (let index = 0; index < zones.length; index += 1) {
    score += ZONE_PENALTY * zoneRepeatWeight(history, order[index].id, zones[index]);
    score += NEIGHBOR_PENALTY * neighborRepeatWeight(history, order, index, zones.length);
  }

  for (let index = zones.length; index < order.length; index += 1) {
    score += BENCH_PENALTY * (history.benchWeightByPerson.get(order[index].id) ?? 0);
  }

  return Math.round(score);
}

// Slumpar en startordning och byter sedan plats på två personer i taget så
// länge det sänker poängen. Görs om från nya slumpade starter för att undvika
// att fastna, och bästa resultatet behålls.
function searchBestOrder(people: PersonRef[], zones: ZoneRef[], history: History, restarts: number) {
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < people.length; i += 1) {
    for (let j = i + 1; j < people.length; j += 1) {
      // Att byta två personer som båda står utanför ändrar ingenting.
      if (i >= zones.length && j >= zones.length) continue;
      pairs.push([i, j]);
    }
  }

  let best: { order: PersonRef[]; score: number } | null = null;

  for (let attempt = 0; attempt < restarts; attempt += 1) {
    const order = shuffle(people);
    let score = scoreOrder(order, zones, history);
    let improved = score > 0;

    while (improved) {
      improved = false;
      for (const [i, j] of shuffle(pairs)) {
        [order[i], order[j]] = [order[j], order[i]];
        const candidate = scoreOrder(order, zones, history);
        if (candidate < score) {
          score = candidate;
          improved = score > 0;
          if (!improved) break;
        } else {
          [order[i], order[j]] = [order[j], order[i]];
        }
      }
    }

    if (!best || score < best.score) {
      best = { order: [...order], score };
      if (score === 0) break;
    }
  }

  return best!;
}

export function generateRotation({
  group,
  zones,
  people,
  previousRotations,
  iterations = 40
}: {
  group: Pick<Group, "id" | "name">;
  zones: ZoneRef[];
  people: PersonRef[];
  previousRotations: PreviousRotation[];
  // Antal slumpade omstarter för sökningen.
  iterations?: number;
}): GeneratedRotation {
  if (zones.length === 0) {
    throw new Error("Det finns inga zoner att tilldela.");
  }

  if (people.length < zones.length) {
    throw new Error(
      `Gruppen ${group.name} har för få aktiva personer för att fylla ${zones.length} zoner.`
    );
  }

  const orderedZones = [...zones].sort((a, b) => a.orderIndex - b.orderIndex);
  const history = buildHistory(previousRotations);
  const { order, score } = searchBestOrder(people, orderedZones, history, Math.max(1, iterations));

  return {
    score,
    assignments: orderedZones.map((zone, index) => ({
      personId: order[index].id,
      zoneId: zone.id,
      zoneIndex: zone.orderIndex,
      personName: order[index].name,
      zoneName: zone.name,
      repeatedZone: zoneRepeatWeight(history, order[index].id, zone) > 0,
      repeatedFrontNeighbor: neighborRepeatWeight(history, order, index, orderedZones.length) > 0
    })),
    benched: order.slice(orderedZones.length).map((person) => ({
      personId: person.id,
      personName: person.name,
      previousBenchCount: history.benchCountByPerson.get(person.id) ?? 0
    }))
  };
}
