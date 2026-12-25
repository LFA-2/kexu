import {
  doneWorking,
  isCardio,
  isTimed,
  type Equipment,
  type Exercise,
  type Muscle,
  type RoutineItem,
  type SessionEntry,
} from "@/lib/fitness";

/** bw: body weight, the weight field means added load. time: counted in seconds (cardio: minutes only). */
type Flag = "bw" | "time" | "bw time";
/** id, name, equipment, level (1 main lift … 3 isolation), movement group, search words, flags */
type Row = [string, string, Equipment, 1 | 2 | 3, string, string, Flag?];

const LIBRARY: Record<Muscle, Row[]> = {
  胸: [
    ["bench", "槓鈴臥推", "槓鈴", 1, "平推", "平板臥推 bench press bp"],
    ["db_bench", "啞鈴臥推", "啞鈴", 1, "平推", "平板啞鈴臥推 dumbbell bench press"],
    ["incline_bench", "上斜臥推", "槓鈴", 1, "上斜推", "上斜槓鈴臥推 上胸 incline bench press"],
    ["db_incline", "上斜啞鈴臥推", "啞鈴", 1, "上斜推", "上胸 incline dumbbell press"],
    ["decline_bench", "下斜臥推", "槓鈴", 2, "下斜推", "下胸 decline bench press"],
    ["smith_bench", "史密斯臥推", "器械", 2, "平推", "smith machine bench press"],
    ["chest_press", "坐姿推胸機", "器械", 2, "平推", "胸推機 推胸器 chest press machine"],
    ["incline_press_m", "上斜推胸機", "器械", 2, "上斜推", "上胸 incline chest press machine hammer strength"],
    ["db_fly", "啞鈴飛鳥", "啞鈴", 3, "夾胸", "dumbbell fly"],
    ["pec_deck", "蝴蝶機夾胸", "器械", 3, "夾胸", "蝴蝶機 夾胸機 pec deck machine fly"],
    ["cable_fly", "滑輪夾胸", "滑輪", 3, "夾胸", "繩索夾胸 龍門架夾胸 cable fly crossover"],
    ["low_cable_fly", "低位滑輪夾胸", "滑輪", 3, "夾胸", "上胸 繩索 low to high cable fly"],
    ["pushup", "伏地挺身", "徒手", 2, "平推", "俯臥撐 push up pushup", "bw"],
    ["knee_pushup", "跪姿伏地挺身", "徒手", 3, "平推", "knee push up", "bw"],
    ["incline_pushup", "上斜伏地挺身", "徒手", 3, "平推", "扶椅 扶牆 incline push up", "bw"],
    ["decline_pushup", "下斜伏地挺身", "徒手", 2, "上斜推", "腳抬高 上胸 decline push up", "bw"],
    ["dip", "雙槓撐體", "徒手", 1, "下斜推", "雙槓臂屈伸 下胸 dips", "bw"],
    ["db_pullover", "啞鈴拉舉", "啞鈴", 3, "過頭拉", "仰臥拉舉 過頭拉 dumbbell pullover"],
  ],
  背: [
    ["deadlift", "硬舉", "槓鈴", 1, "硬舉", "傳統硬舉 硬拉 deadlift dl"],
    ["sumo_deadlift", "相撲硬舉", "槓鈴", 1, "硬舉", "sumo deadlift"],
    ["rack_pull", "架上硬舉", "槓鈴", 2, "硬舉", "半程硬舉 rack pull"],
    ["pullup", "引體向上", "徒手", 1, "垂直拉", "拉單槓 正手引體 pull up pullup", "bw"],
    ["chinup", "反手引體向上", "徒手", 1, "垂直拉", "反握引體 拉單槓 chin up chinup", "bw"],
    ["lat_pulldown", "滑輪下拉", "滑輪", 1, "垂直拉", "高位下拉 背闊肌下拉 lat pulldown"],
    ["close_pulldown", "窄握下拉", "滑輪", 2, "垂直拉", "對握下拉 close grip lat pulldown v bar"],
    ["pulldown_m", "下拉機", "器械", 2, "垂直拉", "器械下拉 pulldown machine"],
    ["straight_pulldown", "直臂下壓", "滑輪", 3, "過頭拉", "直臂下拉 straight arm pulldown"],
    ["row", "槓鈴划船", "槓鈴", 1, "水平拉", "俯身划船 barbell bent over row"],
    ["pendlay_row", "潘德雷划船", "槓鈴", 2, "水平拉", "pendlay row"],
    ["tbar_row", "T 槓划船", "槓鈴", 2, "水平拉", "t bar row tbar"],
    ["db_row", "單臂啞鈴划船", "啞鈴", 1, "水平拉", "單手划船 one arm dumbbell row"],
    ["chest_row", "胸靠啞鈴划船", "啞鈴", 2, "水平拉", "上斜俯臥划船 chest supported incline dumbbell row"],
    ["cable_row", "坐姿划船", "滑輪", 1, "水平拉", "坐姿滑輪划船 seated cable row"],
    ["machine_row", "器械划船", "器械", 2, "水平拉", "坐姿划船機 胸靠划船機 machine row"],
    ["inverted_row", "反向划船", "徒手", 2, "水平拉", "澳洲引體 inverted row australian pull up", "bw"],
    ["band_row", "彈力帶划船", "彈力帶", 2, "水平拉", "resistance band row"],
    ["band_pulldown", "彈力帶下拉", "彈力帶", 2, "垂直拉", "band lat pulldown"],
    ["shrug", "聳肩", "啞鈴", 3, "聳肩", "斜方肌 shrug"],
    ["back_ext", "背伸展", "徒手", 3, "下背", "羅馬椅挺身 山羊挺身 下背 back extension hyperextension", "bw"],
    ["superman", "超人式", "徒手", 3, "下背", "下背 superman", "bw"],
    ["good_morning", "早安運動", "槓鈴", 3, "下背", "下背 good morning"],
  ],
  腿: [
    ["squat", "槓鈴深蹲", "槓鈴", 1, "蹲", "背蹲舉 蹲舉 back squat"],
    ["front_squat", "前蹲舉", "槓鈴", 1, "蹲", "前蹲 front squat"],
    ["hack_squat", "哈克深蹲", "器械", 1, "蹲", "hack squat machine"],
    ["smith_squat", "史密斯深蹲", "器械", 2, "蹲", "smith machine squat"],
    ["goblet_squat", "高腳杯深蹲", "啞鈴", 2, "蹲", "酒杯深蹲 杯式 goblet squat"],
    ["leg_press", "腿推", "器械", 1, "腿推", "腿舉 倒蹬 leg press"],
    ["split_squat", "保加利亞分腿蹲", "啞鈴", 2, "單腳", "後腳抬高蹲 bulgarian split squat bss"],
    ["lunge", "弓箭步", "啞鈴", 2, "單腳", "弓步蹲 lunge"],
    ["walking_lunge", "行走弓箭步", "啞鈴", 2, "單腳", "走路弓步 walking lunge"],
    ["step_up", "登階", "啞鈴", 2, "單腳", "上箱 step up"],
    ["bw_squat", "徒手深蹲", "徒手", 2, "蹲", "空蹲 air squat bodyweight squat", "bw"],
    ["bw_lunge", "徒手弓箭步", "徒手", 2, "單腳", "弓步蹲 bodyweight lunge", "bw"],
    ["wall_sit", "靠牆蹲", "徒手", 3, "蹲", "靠牆坐 wall sit", "bw time"],
    ["jump_squat", "深蹲跳", "徒手", 3, "爆發", "jump squat", "bw"],
    ["box_jump", "跳箱", "徒手", 3, "爆發", "box jump", "bw"],
    ["leg_ext", "腿伸展", "器械", 3, "腿伸展", "腿屈伸 股四頭 leg extension"],
    ["leg_curl", "腿後勾", "器械", 3, "腿後勾", "腿彎舉 俯臥勾腿 膕繩肌 leg curl hamstring"],
    ["seated_curl", "坐姿腿後勾", "器械", 3, "腿後勾", "坐姿腿彎舉 膕繩肌 seated leg curl hamstring"],
    ["nordic", "北歐腿後勾", "徒手", 3, "腿後勾", "北歐挺 nordic hamstring curl", "bw"],
    ["adductor", "大腿內收機", "器械", 3, "內收", "夾腿 內側 hip adduction"],
    ["calf", "提踵", "器械", 3, "小腿", "小腿 舉踵 站姿提踵 calf raise"],
    ["seated_calf", "坐姿提踵", "器械", 3, "小腿", "小腿 舉踵 seated calf raise"],
    ["bw_calf", "徒手提踵", "徒手", 3, "小腿", "小腿 踮腳 bodyweight calf raise", "bw"],
  ],
  臀: [
    ["hip_thrust", "臀推", "槓鈴", 1, "臀推", "槓鈴臀推 hip thrust"],
    ["smith_thrust", "史密斯臀推", "器械", 1, "臀推", "smith hip thrust"],
    ["rdl", "羅馬尼亞硬舉", "槓鈴", 1, "髖鉸鏈", "直腿硬舉 腿後側 romanian deadlift rdl"],
    ["db_rdl", "啞鈴羅馬尼亞硬舉", "啞鈴", 1, "髖鉸鏈", "啞鈴直腿硬舉 腿後側 dumbbell romanian deadlift rdl"],
    ["single_rdl", "單腳羅馬尼亞硬舉", "啞鈴", 2, "髖鉸鏈", "單腳硬舉 single leg rdl"],
    ["pull_through", "滑輪髖伸", "滑輪", 2, "髖鉸鏈", "cable pull through"],
    ["glute_bridge", "臀橋", "徒手", 2, "臀推", "橋式 glute bridge", "bw"],
    ["single_bridge", "單腳臀橋", "徒手", 2, "臀推", "single leg glute bridge", "bw"],
    ["kickback", "滑輪後踢", "滑輪", 3, "後踢", "臀後踢 cable glute kickback"],
    ["donkey_kick", "跪姿後踢腿", "徒手", 3, "後踢", "驢子踢腿 donkey kick", "bw"],
    ["abductor", "髖外展機", "器械", 3, "外展", "臀中肌 外側 hip abduction"],
    ["band_walk", "彈力帶側走", "彈力帶", 3, "外展", "螃蟹走 臀中肌 band walk monster walk"],
    ["clamshell", "蚌殼式", "徒手", 3, "外展", "臀中肌 clamshell", "bw"],
  ],
  肩: [
    ["ohp", "站姿肩推", "槓鈴", 1, "肩推", "肩上推舉 軍事推舉 overhead press ohp military press"],
    ["db_ohp", "啞鈴肩推", "啞鈴", 1, "肩推", "dumbbell shoulder press"],
    ["arnold", "阿諾肩推", "啞鈴", 2, "肩推", "阿諾推舉 arnold press"],
    ["machine_ohp", "肩推機", "器械", 2, "肩推", "坐姿推肩 shoulder press machine"],
    ["smith_ohp", "史密斯肩推", "器械", 2, "肩推", "smith shoulder press"],
    ["push_press", "借力推舉", "槓鈴", 2, "肩推", "push press"],
    ["landmine_press", "地雷管推舉", "槓鈴", 2, "肩推", "landmine press"],
    ["band_ohp", "彈力帶肩推", "彈力帶", 2, "肩推", "band shoulder press"],
    ["pike_pushup", "屈體伏地挺身", "徒手", 2, "肩推", "pike push up", "bw"],
    ["handstand", "靠牆倒立", "徒手", 2, "肩推", "wall handstand hold", "bw time"],
    ["lateral", "側平舉", "啞鈴", 3, "側平舉", "啞鈴側平舉 中三角 lateral raise side raise"],
    ["cable_lateral", "滑輪側平舉", "滑輪", 3, "側平舉", "中三角 cable lateral raise"],
    ["machine_lateral", "側平舉機", "器械", 3, "側平舉", "中三角 lateral raise machine"],
    ["front_raise", "前平舉", "啞鈴", 3, "前平舉", "前三角 front raise"],
    ["rear_fly", "俯身側平舉", "啞鈴", 3, "後三角", "反向飛鳥 後三角 rear delt fly reverse fly"],
    ["reverse_pec", "反向蝴蝶機", "器械", 3, "後三角", "後三角 reverse pec deck rear delt"],
    ["face_pull", "臉拉", "滑輪", 3, "後三角", "面拉 後三角 face pull"],
    ["band_pull", "彈力帶拉開", "彈力帶", 3, "後三角", "後三角 band pull apart"],
    ["prone_ytw", "俯臥 YTW", "徒手", 3, "後三角", "後三角 肩胛 prone y t w raise", "bw"],
    ["shoulder_tap", "平板碰肩", "徒手", 3, "側平舉", "棒式碰肩 shoulder tap", "bw"],
    ["upright_row", "直立划船", "槓鈴", 3, "側平舉", "upright row"],
  ],
  手臂: [
    ["curl", "槓鈴彎舉", "槓鈴", 2, "二頭", "二頭彎舉 barbell curl ez bar biceps"],
    ["db_curl", "啞鈴彎舉", "啞鈴", 2, "二頭", "二頭彎舉 dumbbell curl biceps"],
    ["hammer", "錘式彎舉", "啞鈴", 3, "二頭", "二頭 肱橈肌 hammer curl"],
    ["incline_curl", "上斜啞鈴彎舉", "啞鈴", 3, "二頭", "二頭 incline curl biceps"],
    ["preacher", "牧師椅彎舉", "槓鈴", 3, "二頭", "二頭 preacher curl biceps"],
    ["concentration", "集中彎舉", "啞鈴", 3, "二頭", "二頭 concentration curl biceps"],
    ["cable_curl", "滑輪彎舉", "滑輪", 3, "二頭", "二頭 繩索彎舉 cable curl biceps"],
    ["machine_curl", "二頭彎舉機", "器械", 3, "二頭", "biceps curl machine"],
    ["band_curl", "彈力帶彎舉", "彈力帶", 3, "二頭", "二頭 band curl biceps"],
    ["pushdown", "三頭下壓", "滑輪", 2, "三頭", "繩索下壓 滑輪下壓 triceps pushdown"],
    ["close_bench", "窄握臥推", "槓鈴", 1, "三頭", "三頭 close grip bench press cgbp"],
    ["skull", "仰臥臂屈伸", "槓鈴", 2, "三頭", "碎顱者 法式推舉 三頭 skull crusher triceps extension"],
    ["overhead_ext", "過頭臂屈伸", "啞鈴", 3, "三頭", "頸後臂屈伸 三頭 overhead triceps extension"],
    ["cable_overhead", "滑輪過頭臂屈伸", "滑輪", 3, "三頭", "三頭 cable overhead triceps extension"],
    ["tri_kickback", "俯身臂屈伸", "啞鈴", 3, "三頭", "三頭後踢 triceps kickback"],
    ["bench_dip", "椅上撐體", "徒手", 2, "三頭", "板凳撐體 三頭 bench dip", "bw"],
    ["diamond_pushup", "鑽石伏地挺身", "徒手", 2, "三頭", "窄距伏地挺身 三頭 diamond push up", "bw"],
    ["wrist_curl", "腕彎舉", "啞鈴", 3, "前臂", "前臂 wrist curl forearm"],
  ],
  核心: [
    ["plank", "棒式", "徒手", 1, "支撐", "平板支撐 平板撐 plank", "bw time"],
    ["side_plank", "側棒式", "徒手", 2, "側腹", "側平板 side plank", "bw time"],
    ["crunch", "捲腹", "徒手", 2, "捲腹", "腹肌 crunch", "bw"],
    ["situp", "仰臥起坐", "徒手", 2, "捲腹", "腹肌 sit up situp", "bw"],
    ["leg_raise", "懸吊抬腿", "徒手", 1, "抬腿", "懸垂舉腿 下腹 hanging leg raise", "bw"],
    ["lying_raise", "仰臥抬腿", "徒手", 2, "抬腿", "下腹 lying leg raise", "bw"],
    ["ab_wheel", "健腹輪", "其他", 2, "支撐", "滾輪 ab wheel rollout", "bw"],
    ["cable_crunch", "滑輪捲腹", "滑輪", 2, "捲腹", "跪姿繩索捲腹 cable crunch"],
    ["machine_crunch", "捲腹機", "器械", 2, "捲腹", "腹肌機 ab crunch machine"],
    ["russian_twist", "俄羅斯轉體", "徒手", 3, "側腹", "側腹 russian twist", "bw"],
    ["woodchop", "滑輪伐木", "滑輪", 3, "側腹", "伐木 cable wood chop"],
    ["pallof", "帕洛夫推", "滑輪", 3, "側腹", "抗旋轉 pallof press"],
    ["bicycle", "腳踏車捲腹", "徒手", 3, "側腹", "空中腳踏車 bicycle crunch", "bw"],
    ["dead_bug", "死蟲式", "徒手", 3, "支撐", "dead bug", "bw"],
    ["bird_dog", "鳥狗式", "徒手", 3, "支撐", "bird dog", "bw"],
    ["hollow", "空心支撐", "徒手", 3, "支撐", "hollow hold", "bw time"],
    ["mountain", "登山者", "徒手", 3, "抬腿", "登山式 mountain climber", "bw time"],
    ["vup", "V 字捲腹", "徒手", 3, "抬腿", "兩頭起 v up", "bw"],
  ],
  全身: [
    ["clean", "爆發上搏", "槓鈴", 1, "爆發", "上膊 power clean"],
    ["clean_jerk", "挺舉", "槓鈴", 1, "爆發", "clean and jerk"],
    ["snatch", "抓舉", "槓鈴", 1, "爆發", "snatch"],
    ["thruster", "深蹲推舉", "槓鈴", 1, "蹲推", "火箭推 thruster"],
    ["db_thruster", "啞鈴深蹲推舉", "啞鈴", 1, "蹲推", "火箭推 dumbbell thruster"],
    ["kb_swing", "壺鈴擺盪", "壺鈴", 2, "爆發", "盪壺 kettlebell swing"],
    ["turkish", "土耳其起身", "壺鈴", 2, "負重", "turkish get up tgu"],
    ["farmer", "農夫走路", "啞鈴", 2, "負重", "農夫行走 握力 farmer walk carry", "time"],
    ["burpee", "波比跳", "徒手", 2, "爆發", "burpee", "bw"],
    ["bear_crawl", "熊爬", "徒手", 3, "負重", "bear crawl", "bw time"],
    ["jumping_jack", "開合跳", "徒手", 3, "爆發", "jumping jack", "bw time"],
    ["wall_ball", "牆球", "其他", 2, "蹲推", "藥球 wall ball"],
    ["battle_rope", "戰繩", "其他", 3, "負重", "battle rope", "time"],
  ],
  有氧: [
    ["run", "跑步", "徒手", 1, "跑", "慢跑 路跑 run jog"],
    ["treadmill", "跑步機", "器械", 1, "跑", "treadmill"],
    ["walk", "快走", "徒手", 2, "跑", "走路 散步 健走 walk"],
    ["incline_walk", "跑步機爬坡", "器械", 2, "跑", "坡度走 incline walk 12 3 30"],
    ["bike", "騎腳踏車", "其他", 1, "騎", "單車 自行車 ubike cycling bike"],
    ["spin", "飛輪", "器械", 1, "騎", "健身車 室內單車 spinning stationary bike"],
    ["swim", "游泳", "徒手", 1, "全身有氧", "swim"],
    ["rower", "划船機", "器械", 1, "全身有氧", "測功儀 rowing machine erg"],
    ["elliptical", "滑步機", "器械", 2, "全身有氧", "橢圓機 elliptical"],
    ["stair_machine", "登階機", "器械", 2, "爬", "樓梯機 stair climber stairmaster", "time"],
    ["stairs", "爬樓梯", "徒手", 2, "爬", "stairs", "time"],
    ["hike", "爬山", "徒手", 2, "爬", "健行 登山 hike"],
    ["rope", "跳繩", "其他", 2, "全身有氧", "jump rope", "time"],
    ["hiit", "間歇訓練", "徒手", 2, "全身有氧", "高強度間歇 hiit tabata", "time"],
    ["aerobics", "有氧舞蹈", "徒手", 3, "課程", "舞蹈 zumba dance aerobics", "time"],
    ["boxing", "拳擊", "其他", 3, "課程", "拳擊有氧 泰拳 boxing", "time"],
    ["yoga", "瑜伽", "徒手", 3, "課程", "瑜珈 皮拉提斯 yoga pilates", "time"],
    ["stretch", "伸展", "徒手", 3, "課程", "拉筋 滾筒 放鬆 stretching foam roll mobility", "time"],
    ["basketball", "籃球", "其他", 3, "球類", "打球 basketball", "time"],
    ["badminton", "羽球", "其他", 3, "球類", "羽毛球 打球 badminton", "time"],
    ["table_tennis", "桌球", "其他", 3, "球類", "乒乓球 打球 table tennis", "time"],
    ["tennis", "網球", "其他", 3, "球類", "打球 tennis", "time"],
    ["volleyball", "排球", "其他", 3, "球類", "打球 volleyball", "time"],
    ["soccer", "足球", "其他", 3, "球類", "踢球 soccer football", "time"],
    ["climbing", "攀岩", "其他", 3, "球類", "抱石 climbing bouldering", "time"],
  ],
};

export const BUILTIN_EXERCISES: Exercise[] = Object.entries(LIBRARY).flatMap(([muscle, rows]) =>
  rows.map(
    ([id, name, equipment, level, pattern, alias, flag]): Exercise => ({
      id: `bi_${id}`,
      name,
      kind: muscle === "有氧" ? "cardio" : "strength",
      muscle: muscle as Muscle,
      equipment,
      level,
      pattern,
      alias,
      ...(flag?.includes("bw") ? { bodyweight: true } : {}),
      ...(flag?.includes("time") ? { measure: "time" as const } : {}),
    }),
  ),
);

/** Shown under 常用 before there is any history. */
export const STARTER_IDS = [
  "bench", "squat", "deadlift", "ohp", "lat_pulldown", "cable_row", "db_bench", "db_ohp",
  "leg_press", "lateral", "db_curl", "pushdown", "pushup", "pullup", "plank", "run",
].map((id) => `bi_${id}`);

/** Lower-case, no spaces, full-width letters and digits folded to half-width. */
export const normalize = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/g, "");

/** Whether every character of `q` appears in `text` in order (槓臥 → 槓鈴臥推). */
function subsequence(text: string, q: string) {
  let i = 0;
  for (const ch of text) if (ch === q[i]) i++;
  return i >= q.length;
}

/** In Chinese the head word comes last: 槓鈴深蹲 is a squat, 深蹲跳 is a jump. */
function matchRank(ex: Exercise, words: string[]) {
  const name = normalize(ex.name);
  const whole = words.join("");
  if (name === whole) return 0;
  if (name.endsWith(whole) || ex.pattern === whole) return 1;
  if (name.includes(whole)) return 2;
  const alias = (ex.alias ?? "").toLowerCase();
  const aliasFlat = normalize(alias);
  if (alias.split(" ").includes(whole)) return 3;
  if (aliasFlat.includes(whole)) return 4;
  const all = `${name}${aliasFlat}${ex.muscle}${ex.equipment ?? ""}`;
  if (words.every((w) => all.includes(w))) return 5;
  if (whole.length >= 2 && subsequence(name, whole)) return 6;
  return -1;
}

/** Best match first; ties go to what the person trains most, then to the bigger lifts. */
export function searchExercises(list: Exercise[], query: string, usage: Map<string, number>) {
  const words = query.normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return list;
  return list
    .flatMap((ex) => {
      const rank = matchRank(ex, words);
      return rank < 0 ? [] : [{ ex, rank }];
    })
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        (usage.get(b.ex.id) ?? 0) - (usage.get(a.ex.id) ?? 0) ||
        (a.ex.level ?? 2) - (b.ex.level ?? 2),
    )
    .map((x) => x.ex);
}

/** Stand-ins for an exercise: same movement first, then the rest of the same muscle. */
export function similarExercises(list: Exercise[], ex: Exercise, usage: Map<string, number>) {
  const score = (o: Exercise) =>
    (ex.pattern && o.pattern === ex.pattern ? 0 : 10) + (o.level ?? 2) - Math.min(5, usage.get(o.id) ?? 0) / 10;
  return list
    .filter((o) => o.id !== ex.id && o.muscle === ex.muscle && !o.hidden)
    .sort((a, b) => score(a) - score(b));
}

/** Sets and reps for an exercise just added to a menu: what was done last time, else a sensible default. */
export function defaultItem(ex: Exercise, last?: SessionEntry): RoutineItem {
  if (isCardio(ex)) {
    return {
      exerciseId: ex.id,
      minutes: last?.cardio?.minutes || 30,
      ...(last?.cardio?.distance ? { distance: last.cardio.distance } : {}),
    };
  }
  const done = doneWorking(last?.sets).filter((x) => x.type !== "drop");
  if (done.length > 0) {
    return { exerciseId: ex.id, sets: done.length, reps: Math.max(...done.map((x) => x.reps)) };
  }
  if (isTimed(ex)) return { exerciseId: ex.id, sets: 3, reps: 30 };
  if (ex.bodyweight) return { exerciseId: ex.id, sets: 3, reps: ex.level === 1 ? 8 : 12 };
  if (ex.level === 1) return { exerciseId: ex.id, sets: 4, reps: 8 };
  return { exerciseId: ex.id, sets: 3, reps: ex.level === 3 ? 12 : 10 };
}
