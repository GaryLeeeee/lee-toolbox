export const mealTagGroups = [
  { label: '类型', tags: ['面', '饭', '粉', '粥', '饺子/馄饨', '其他'] },
  { label: '口味', tags: ['辣', '不辣'] },
] as const

export type MealTag = typeof mealTagGroups[number]['tags'][number]

interface Meal {
  name: string
  tags: readonly MealTag[]
}

const defaultMealTags = new Map<string, readonly MealTag[]>([
  ['兰州牛肉面', ['面', '不辣']],
  ['黄焖鸡米饭', ['饭', '不辣']],
  ['麻辣烫', ['其他', '辣']],
  ['水饺', ['饺子/馄饨', '不辣']],
  ['盖浇饭', ['饭']],
  ['煲仔饭', ['饭', '不辣']],
  ['桂林米粉', ['粉', '不辣']],
  ['馄饨', ['饺子/馄饨', '不辣']],
  ['蛋炒饭', ['饭', '不辣']],
  ['汉堡', ['其他', '不辣']],
  ['砂锅粥', ['粥', '不辣']],
  ['家常小炒', ['其他']],
  ['重庆小面', ['面', '辣']],
  ['担担面', ['面', '辣']],
  ['番茄鸡蛋面', ['面', '不辣']],
  ['葱油拌面', ['面', '不辣']],
  ['日式豚骨拉面', ['面', '不辣']],
  ['意式肉酱面', ['面', '不辣']],
  ['麻婆豆腐盖饭', ['饭', '辣']],
  ['辣椒炒肉盖饭', ['饭', '辣']],
  ['叉烧饭', ['饭', '不辣']],
  ['日式牛肉饭', ['饭', '不辣']],
  ['虾仁滑蛋饭', ['饭', '不辣']],
  ['酸辣粉', ['粉', '辣']],
  ['螺蛳粉', ['粉', '辣']],
  ['新疆炒米粉', ['粉', '辣']],
  ['过桥米线', ['粉', '不辣']],
  ['潮汕粿条', ['粉', '不辣']],
  ['红油抄手', ['饺子/馄饨', '辣']],
  ['锅贴', ['饺子/馄饨', '不辣']],
  ['皮蛋瘦肉粥', ['粥', '不辣']],
  ['南瓜小米粥', ['粥', '不辣']],
  ['麻辣香锅', ['其他', '辣']],
  ['香辣烤鱼', ['其他', '辣']],
  ['潮汕牛肉火锅', ['其他', '不辣']],
  ['鸡肉沙拉', ['其他', '不辣']],
])

const knownTags = new Set<string>(mealTagGroups.flatMap<MealTag>(group => group.tags))
export const defaultMenu = Array.from(defaultMealTags, ([name, tags]) => `${name} | ${tags.join(' ')}`).join('\n')

export function parseMealMenu(menu: string): Meal[] {
  const meals = new Map<string, Meal>()

  for (const entry of menu.split(/[\n\r,，、]+/)) {
    const [rawName, rawTags] = entry.split(/[|｜]/, 2)
    const name = rawName.trim()
    if (!name || meals.has(name)) continue

    const tags = rawTags?.split(/\s+/).filter((tag): tag is MealTag => knownTags.has(tag))
      ?? defaultMealTags.get(name) ?? []
    meals.set(name, { name, tags: [...new Set(tags)] })
  }

  return [...meals.values()]
}
