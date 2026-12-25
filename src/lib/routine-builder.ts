import { defaultItem } from "@/lib/exercise-library";
import { isCardio, type Equipment, type Exercise, type Muscle, type RoutineItem } from "@/lib/fitness";
import type { HistoryIndex } from "@/lib/workout";

export type Gear = "gym" | "dumbbell" | "body";

export const GEARS: { id: Gear; label: string; allow: Equipment[] }[] = [
  { id: "gym", label: "健身房", allow: ["槓鈴", "啞鈴", "器械", "滑輪", "徒手", "壺鈴", "其他"] },
  { id: "dumbbell", label: "啞鈴＋徒手", allow: ["啞鈴", "徒手", "壺鈴", "彈力帶"] },
  { id: "body", label: "只有徒手", allow: ["徒手"] },
];

export const DURATIONS = [30, 45, 60, 75, 90];

/** Big muscles first, so the hard lifts come while fresh. */
const ORDER: Muscle[] = ["全身", "腿", "背", "胸", "臀", "肩", "手臂", "核心", "有氧"];

export const sortMuscles = (list: Muscle[]) => [...list].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

/** Same estimate as routineMinutes. */
const MIN_PER_SET = 2.5;

/** What a session for each muscle is made of, most important movement first. */
const BLUEPRINT: Record<Muscle, string[]> = {
  胸: ["平推", "上斜推", "夾胸", "下斜推", "夾胸", "平推"],
  背: ["垂直拉", "水平拉", "硬舉", "水平拉", "過頭拉", "下背"],
  腿: ["蹲", "腿推", "腿後勾", "腿伸展", "小腿", "單腳"],
  臀: ["臀推", "髖鉸鏈", "外展", "後踢", "髖鉸鏈", "臀推"],
  肩: ["肩推", "側平舉", "後三角", "前平舉", "側平舉", "後三角"],
  手臂: ["二頭", "三頭", "二頭", "三頭", "前臂", "二頭"],
  核心: ["支撐", "捲腹", "抬腿", "側腹", "支撐", "捲腹"],
  全身: ["蹲推", "爆發", "負重", "爆發", "蹲推", "負重"],
  有氧: [],
};

/**
 * A menu for the chosen muscles that fits the time. Muscles take turns filling their blueprint until the
 * sets run out. What the person already trains is preferred; `round` steps to other picks.
 */
export function buildRoutine({
  muscles,
  minutes,
  gear,
  exercises,
  history,
  round = 0,
}: {
  muscles: Muscle[];
  minutes: number;
  gear: Gear;
  exercises: Exercise[];
  history: HistoryIndex;
  round?: number;
}): RoutineItem[] {
  const allow = GEARS.find((g) => g.id === gear)!.allow;
  const picked = sortMuscles(muscles);
  const strength = picked.filter((m) => m !== "有氧");
  const cardioMin = !picked.includes("有氧")
    ? 0
    : strength.length
      ? Math.max(10, Math.round((minutes * 0.3) / 5) * 5)
      : minutes;

  const uses = (ex: Exercise) => history.get(ex.id)?.length ?? 0;
  const byHabit = (a: Exercise, b: Exercise) => uses(b) - uses(a) || (a.level ?? 2) - (b.level ?? 2);
  const pool = (m: Muscle) =>
    exercises
      .filter((ex) => ex.muscle === m && !ex.hidden && (!ex.equipment || allow.includes(ex.equipment)))
      .sort(byHabit);

  const plan = strength.map((m) => ({ list: pool(m), pattern: [...BLUEPRINT[m]], items: [] as RoutineItem[] }));
  const used = new Set<string>();
  /** Next movement in the blueprint that this gear can do; after that, anything left for the muscle. */
  const take = (p: (typeof plan)[number]) => {
    while (p.pattern.length) {
      const pattern = p.pattern.shift();
      const options = p.list.filter((ex) => ex.pattern === pattern && !used.has(ex.id));
      if (options.length) return options[round % options.length];
    }
    return p.list.find((ex) => !used.has(ex.id));
  };

  let setsLeft = Math.round((minutes - cardioMin) / MIN_PER_SET);
  for (let added = true; added && setsLeft >= 3; ) {
    added = false;
    for (const p of plan) {
      const ex = setsLeft >= 3 && p.items.length < 6 ? take(p) : undefined;
      if (!ex) continue;
      const base = defaultItem(ex, history.get(ex.id)?.[0]?.entry);
      const sets = Math.min(Math.max(base.sets ?? 3, 3), 4, setsLeft);
      used.add(ex.id);
      p.items.push({ ...base, sets });
      setsLeft -= sets;
      added = true;
    }
  }

  const out = plan.flatMap((p) => p.items);
  if (cardioMin > 0) {
    const options = pool("有氧").filter((ex) => isCardio(ex) && ex.pattern !== "球類" && ex.pattern !== "課程");
    const ex = options[round % Math.max(1, Math.min(4, options.length))];
    if (ex) out.push({ exerciseId: ex.id, minutes: cardioMin });
  }
  return out;
}

/** 胸＋肩, or 全身 when nearly everything is picked. */
export function routineName(muscles: Muscle[]) {
  const list = sortMuscles(muscles);
  return list.filter((m) => m !== "有氧").length >= 5 ? "全身" : list.join("＋");
}

export type ProgramRoutine = { name: string; muscle?: Muscle; note: string; items: RoutineItem[]; days: number[] };
export type Program = { name: string; desc: string; routines: ProgramRoutine[] };

const st = (id: string, sets: number, reps: number): RoutineItem => ({ exerciseId: `bi_${id}`, sets, reps });
const ca = (id: string, minutes: number, distance?: number): RoutineItem => ({
  exerciseId: `bi_${id}`,
  minutes,
  ...(distance ? { distance } : {}),
});

export const PROGRAMS: Program[] = [
  {
    name: "全身入門 A／B",
    desc: "A、B 交替，適合剛開始重訓",
    routines: [
      { name: "全身 A", note: "", days: [1, 5], items: [st("squat", 3, 8), st("bench", 3, 8), st("row", 3, 8), st("plank", 3, 45)] },
      { name: "全身 B", note: "", days: [3], items: [st("deadlift", 3, 5), st("ohp", 3, 8), st("lat_pulldown", 3, 10), st("lunge", 3, 10)] },
    ],
  },
  {
    name: "推／拉／腿",
    desc: "練熟了可以一週走兩輪",
    routines: [
      { name: "推（胸肩三頭）", note: "", days: [1], items: [st("bench", 4, 8), st("incline_bench", 3, 10), st("ohp", 3, 8), st("lateral", 3, 15), st("pushdown", 3, 12)] },
      { name: "拉（背二頭）", note: "", days: [3], items: [st("deadlift", 3, 5), st("pullup", 3, 8), st("row", 3, 10), st("face_pull", 3, 15), st("curl", 3, 12)] },
      { name: "腿", muscle: "腿", note: "", days: [5], items: [st("squat", 4, 8), st("rdl", 3, 10), st("leg_press", 3, 12), st("leg_curl", 3, 12), st("calf", 4, 15)] },
    ],
  },
  {
    name: "上下半身分開",
    desc: "每個部位一週練兩次",
    routines: [
      { name: "上半身 A", note: "", days: [1], items: [st("bench", 4, 6), st("row", 4, 8), st("db_ohp", 3, 10), st("lat_pulldown", 3, 10), st("db_curl", 3, 12), st("pushdown", 3, 12)] },
      { name: "下半身 A", note: "", days: [2], items: [st("squat", 4, 6), st("rdl", 3, 8), st("leg_press", 3, 12), st("leg_curl", 3, 12), st("calf", 4, 12)] },
      { name: "上半身 B", note: "", days: [4], items: [st("ohp", 4, 6), st("pullup", 4, 8), st("incline_bench", 3, 10), st("cable_row", 3, 10), st("lateral", 3, 15), st("skull", 3, 12)] },
      { name: "下半身 B", note: "", days: [5], items: [st("deadlift", 3, 5), st("split_squat", 3, 10), st("hip_thrust", 3, 10), st("leg_ext", 3, 15), st("leg_raise", 3, 12)] },
    ],
  },
  {
    name: "在家徒手",
    desc: "不用任何器材",
    routines: [
      { name: "徒手 上半身", note: "", days: [1], items: [st("pushup", 4, 12), st("pike_pushup", 3, 8), st("superman", 3, 15), st("bench_dip", 3, 12), st("plank", 3, 40)] },
      { name: "徒手 下半身", note: "", days: [3], items: [st("bw_squat", 4, 20), st("bw_lunge", 3, 12), st("glute_bridge", 3, 15), st("bw_calf", 3, 20), st("wall_sit", 3, 40)] },
      { name: "徒手 全身", note: "", days: [6], items: [st("burpee", 3, 10), st("pushup", 3, 12), st("bw_squat", 3, 20), st("lying_raise", 3, 12), st("mountain", 3, 30)] },
    ],
  },
  {
    name: "5K 跑步入門",
    desc: "兩次短的，加一次長距離",
    routines: [
      { name: "輕鬆跑", muscle: "有氧", note: "能說話的速度", days: [2], items: [ca("run", 30, 4)] },
      { name: "間歇跑", muscle: "有氧", note: "快跑 1 分＋慢跑 2 分 × 8", days: [4], items: [ca("run", 25, 3.5)] },
      { name: "長距離", muscle: "有氧", note: "", days: [7], items: [ca("run", 45, 6)] },
    ],
  },
];
