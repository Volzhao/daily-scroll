# 「每日奏折」技术方案设计（V1）

## 1. 整体架构

- **前端**：微信小程序（基础库 ≥ 3.7.1）  
  - 使用 `wx.cloud` / `wx.cloud.extend.AI` 调用 CloudBase 能力和腾讯混元 2.0 模型  
  - 页面目录：`miniprogram/pages/*`
- **后端**：CloudBase 文档型数据库 + 云函数（如需自定义逻辑，可选）  
  - 日志、聚合统计尽量通过前端按需查询 + 简单聚合完成，V1 不强依赖复杂云函数  
- **AI 能力**：CloudBase AI · 小程序接入  
  - 模型 Provider：`hunyuan-exp`  
  - 模型：`hunyuan-2.0-instruct-20251111` 或官方推荐混元 2.0 聊天模型  
  - 调用方式：`wx.cloud.extend.AI.createModel("hunyuan-exp")` + `streamText` / `generateText`（参考官方文档 [小程序 AI 快速开始](https://docs.cloudbase.net/ai/quickstart/miniprogram)）

---

## 2. 目录结构设计（建议）

```text
weixinproject/
  miniprogram/
    app.js
    app.json
    app.wxss
    project.config.json   (由开发者工具生成，可手动补充示例)
    utils/
      ai.js              # 封装混元 2.0 太傅点评调用
    pages/
      home/              # 首页（国家阶段 + 今日目标 + 入口）
        index.js
        index.json
        index.wxml
        index.wxss
      edit/              # 新建/编辑奏折 + AI 点评展示
        index.js
        index.json
        index.wxml
        index.wxss
      review/            # 历史复盘（仪表盘 + 列表）
        index.js
        index.json
        index.wxml
        index.wxss
      settings/          # 设置每日目标等
        index.js
        index.json
        index.wxml
        index.wxss
```

> 说明：V1 可仅实现 `home` + `edit` + `review` + `settings` 四个页面，功能对应产品文档中的首页、编辑页、复盘页、设置页。

---

## 3. CloudBase 与 AI 初始化方案

### 3.1 `app.js`

- 在小程序启动时初始化 CloudBase：

```js
// miniprogram/app.js
App({
  onLaunch() {
    wx.cloud.init({
      env: "<YOUR_ENV_ID>", // TODO: 替换为实际云开发环境 ID
    });
  },
});
```

### 3.2 AI 模型封装（`utils/ai.js`）

- 封装一个用于太傅点评的函数，隐藏 `streamText` 细节：

```js
// miniprogram/utils/ai.js
const provider = "hunyuan-exp";
const modelName = "hunyuan-2.0-instruct-20251111"; // 腾讯官方推荐混元 2.0 指令模型

function getSystemPrompt() {
  return (
    "你是一位言辞犀利、学识渊博且忠言不讳的古代太傅，专门为皇帝批阅奏折。\n" +
    "你深知练习与进步不易，会在指出问题之前，先肯定奏折中值得鼓励之处，用适度的赞赏激励陛下持续书写与思考。\n" +
    "请用简洁、有文采的文言或半文言风格，对下面的「奏折」内容进行点评。\n" +
    "要求：\n" +
    "1. 先用 1–2 句总体正向评价，肯定立意或努力之处，再简要判断其总体见解优劣。\n" +
    '2. 分点指出奏折在「观点洞见」「论证结构」「逻辑严密度」上的优点与不足，优点与不足都要写。\n' +
    "3. 从「表达与文字」角度给出 2–3 条具体修改建议，可示范 1–2 句更好的表述方式。\n" +
    "4. 整体语气应「忠言不讳而不失温厚」，既可犀利指出问题，又要以鼓励为主，强调「可以如何进一步写得更好」。"
  );
}

export async function requestTaifuComment(content) {
  const model = wx.cloud.extend.AI.createModel(provider);
  const systemPrompt = getSystemPrompt();

  // 简化处理：直接用 generateText，首版不做流式 UI
  const res = await model.generateText({
    model: modelName,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content },
    ],
  });

  if (!res || !res.choices || !res.choices.length) {
    throw new Error("太傅暂无回音");
  }

  return res.choices[0].message.content;
}
```

> 若后续需要更好的加载体验，可以切换为 `streamText` 并利用 `onText` 回调实现流式文字逐步展示，调用方式参考官方文档与 `ai-model-wechat` skill。

---

## 4. 页面交互与数据流（简要）

### 4.1 首页（`pages/home`）

- **展示数据**
  - 当前国家阶段（根据本地缓存或从数据库拉取聚合结果）  
  - 今日目标（篇数 / 字数）与当前完成度  
  - 今日已写统计（篇数 / 字数）
- **交互**
  - 「批阅今日奏折」→ 跳转到 `pages/edit`  
  - 「历史复盘」→ 跳转到 `pages/review`  
  - 「设置」→ 跳转到 `pages/settings`

### 4.2 编辑页（`pages/edit`）

- **本地 state**
  - `category`、`titleOrLink`、`sourceType`、`content`、`isSubmitting`、`aiComment`
- **流程**
  1. 用户填写/粘贴标题或链接，选择分类，输入正文。  
  2. 点击「提交并请太傅批阅」：  
     - 前端校验非空与长度；  
     - 调用云数据库写入一条记录（状态为「已提交，未点评」）；  
     - 调用 `requestTaifuComment` 获取点评文本；  
     - 成功后更新该记录 `aiComment` 字段与状态，并在页面展示点评。  
  3. 页面内保留「再次修改」能力（可选）。

### 4.3 复盘页（`pages/review`）

- **数据获取**
  - 使用 `wx.cloud.database()` 查询当前用户在 `notes` 集合里的记录：  
    - 聚合统计：累计天数、连续天数、篇数、字数；  
    - 列表：按日期倒序分页查询。
- **展示**
  - 顶部仪表盘模块 + 列表 + 筛选条件（分类 / 日期范围）。

### 4.4 设置页（`pages/settings`）

- 通过 `users` 集合保存每个用户的每日目标配置：  
  - 读取并展示当前值 → 用户修改 → 提交写回数据库。  
  - 首页进入时读取该配置，结合 `notes` 统计渲染目标完成度。

---

## 5. CloudBase 数据设计落地（与 PRD 对齐）

- `users` 集合：  
  - `_id`（openid）  
  - `settings.dailyTargetCount`、`settings.dailyTargetWords` 等。  
- `notes` 集合：  
  - `_id`  
  - `openid`、`date`、`title`、`sourceLink`、`sourceType`、`category`、`content`、`wordCount`、`aiComment`、`aiModel`、`status`、`createdAt`、`updatedAt`。  
- 统计逻辑首版以前端查询 + 聚合为主，后续如有性能需求再增加云函数预聚合。

---

## 6. 后续实现建议

1. 使用微信开发者工具创建小程序项目，将 `miniprogram` 目录作为项目根目录或 `miniprogramRoot`。  
2. 在 CloudBase 控制台开通云开发环境，获取 `envId`，替换 `app.js` 中的占位字符串。  
3. 在控制台中开启 AI 能力，确认混元 2.0 模型可用（结合你领取的 1 亿 Token 配额）。  
4. 按上述目录与封装逐步实现各页面逻辑，并使用真机调试流畅度与 AI 调用时延。

