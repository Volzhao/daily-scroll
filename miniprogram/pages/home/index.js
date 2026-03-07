require("../../utils/cloud");
const db = wx.cloud.database();
const NOTES_COLLECTION = "scroll-review"; // 你在云开发中新建的集合名

function formatDate(date) {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** 下一阶段条件：与 calcStage 一致，用于计算「当前阶段→下一阶段」进度 */
const STAGE_NEXT = {
  战后重建: { days: 3, count: 3, words: 0 },
  百废待兴: { days: 7, count: 7, words: 3000 },
  励精图治: { days: 21, count: 15, words: 10000 },
  小康有成: { days: 45, count: 35, words: 30000 },
  升平盛世: null, // 已是最高
};

function calcStage(stats) {
  const days = stats.totalDays || 0;
  const count = stats.totalCount || 0;
  const words = stats.totalWords || 0;

  if (days >= 45 && count >= 35 && words >= 30000) {
    return {
      name: "升平盛世",
      slogan: "海晏河清，文治日兴",
      desc: "国泰民安，文治武功，天下归心。此时的批阅与复盘，已不仅是治理之需，更是传承文明、开创未来的使命。每一篇奏折，都是盛世华章的重要注脚。",
    };
  }
  if (days >= 21 && count >= 15 && words >= 10000) {
    return {
      name: "小康有成",
      slogan: "民生渐安，治道日彰",
      desc: "国势日盛，民生渐稳，百姓衣食无忧，社会秩序井然。此时需进一步深化治理，通过深度阅读与复盘，提升治理能力与个人素养，为迈向更高层次的繁荣做好准备。",
    };
  }
  if (days >= 7 && count >= 7 && words >= 3000) {
    return {
      name: "励精图治",
      slogan: "笃行不怠，日就月将",
      desc: "国步初稳，百废待举，然非一蹴可就。需以日拱一卒之韧，勤批阅、广见闻，方能积跬步以至千里。此阶段重在夯实根基，以持续的阅读与思考，为国家治理与个人成长筑牢基石。",
    };
  }
  if (days >= 3 && count >= 3) {
    return {
      name: "百废待兴",
      slogan: "日拱一卒，功不唐捐",
      desc: "历经初始积累，国势初有起色，各项事业开始复苏。但百废待举，仍需勤勉不辍，通过持续的阅读与思考，逐步理清治理思路，为国家走向繁荣积蓄力量。",
    };
  }
  return {
    name: "战后重建",
    slogan: "山河重整，国基初奠",
    desc: "山河破碎，疮痍满目，国基未稳。需先从批阅奏折做起，体察民情、了解国情，逐步恢复秩序，为后续发展奠定基础。此阶段是一切的起点，每一次批阅都是重整河山的一步。",
  };
}

/**
 * 计算「当前阶段 → 下一阶段」的进度 0–100。
 * 达标 100% 时 calcStage 已会返回下一阶段，卡片会立即切换。
 */
function getStageProgressPercent(stats, stageName) {
  const next = STAGE_NEXT[stageName];
  if (!next) return 100; // 升平盛世已是最高
  const days = stats.totalDays || 0;
  const count = stats.totalCount || 0;
  const words = stats.totalWords || 0;
  let p = 1;
  if (next.days) p = Math.min(p, days / next.days);
  if (next.count) p = Math.min(p, count / next.count);
  if (next.words) p = Math.min(p, words / next.words);
  return Math.min(100, Math.round(p * 100));
}

Page({
  data: {
    countryNameTag: "国情",
    stage: {
      name: "战后重建",
      slogan: "山河重整，国基初奠",
      desc: "山河破碎，疮痍满目，国基未稳。需先从批阅奏折做起，体察民情、了解国情，逐步恢复秩序，为后续发展奠定基础。此阶段是一切的起点，每一次批阅都是重整河山的一步。",
    },
    stageExpanded: false,
    stageRulesText:
      "· 战后重建：初始阶段（无数据或未达到下一阶段条件时）\n· 百废待兴：累计批阅满 3 天且至少 3 篇\n· 励精图治：累计批阅满 7 天且至少 7 篇、累计 3000 字\n· 小康有成：累计批阅满 21 天且至少 15 篇、累计 1 万字\n· 升平盛世：累计批阅满 45 天且至少 35 篇、累计 3 万字",
    today: { count: 0, words: 0 },
    todaySlogan: "所思所悟，皆入奏章",
    targetsText: "1 篇",
    targetCount: 1,
    progressPercent: 0,
    stageProgressPercent: 0,
    progressHint: "今日尚未批阅奏章",
    streakDays: 0,
    hasSeenNavTip: false,
  },

  onShow() {
    if (this.getTabBar && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 });
    }
    const settings = wx.getStorageSync("mrzz_settings") || {};
    const countryName = (settings.countryName || "").trim();
    const countryNameTag = countryName ? `${countryName}国情` : "国情";
    const slogans = [
      "所思所悟，皆入奏章",
      "读而有记，奏以心声",
      "一纸奏章，启悟圣心",
    ];
    const todaySlogan = slogans[Math.floor(Math.random() * slogans.length)];
    const hasSeenNavTip = !!wx.getStorageSync("mrzz_hasSeenNavTip");
    this.setData({ countryNameTag, todaySlogan, hasSeenNavTip });
    this.loadStats();
    this.loadTargets();
  },


  async loadStats() {
    try {
      const todayStr = formatDate(new Date());
      const res = await db.collection(NOTES_COLLECTION).get();
      const list = res.data || [];

      const byDate = {};
      let totalCount = 0;
      let totalWords = 0;
      let todayCount = 0;
      let todayWords = 0;

      list.forEach((item) => {
        const date = item.date || todayStr;
        const words = item.wordCount || (item.content ? item.content.length : 0);

        byDate[date] = true;
        totalCount += 1;
        totalWords += words;

        if (date === todayStr) {
          todayCount += 1;
          todayWords += words;
        }
      });

      const totalDays = Object.keys(byDate).length;
      const dateSet = new Set(Object.keys(byDate));
      let streakDays = 0;
      const cursor = new Date(todayStr);
      while (dateSet.has(formatDate(cursor))) {
        streakDays += 1;
        cursor.setDate(cursor.getDate() - 1);
      }

      const stats = { totalDays, totalCount, totalWords };
      const stage = calcStage(stats);
      const stageProgressPercent = getStageProgressPercent(stats, stage.name);
      this.setData({
        stage,
        stageProgressPercent,
        today: { count: todayCount, words: todayWords },
        streakDays,
      });
      this.loadTargets();
    } catch (e) {
      console.error("加载统计失败", e);
    }
  },

  loadTargets() {
    const settings = wx.getStorageSync("mrzz_settings") || {};
    const count = settings.dailyTargetCount || 1;
    const words = settings.dailyTargetWords || 0;

    const parts = [];
    if (count) parts.push(`${count} 篇`);
    if (words) parts.push(`${words} 字`);
    const targetsText = parts.length ? parts.join(" · ") : "1 篇";

    const todayCount = this.data.today.count || 0;
    const targetCount = count || 1;
    const progressPercent = targetCount
      ? Math.min(100, Math.round((todayCount / targetCount) * 100))
      : 0;
    let progressHint = "今日尚未批阅奏章";
    if (todayCount >= targetCount) progressHint = "今日目标已达成";
    else if (todayCount > 0) progressHint = "再接再厉";

    this.setData({
      targetsText,
      targetCount,
      progressPercent,
      progressHint,
    });
  },

  toggleStageExpand() {
    this.setData({ stageExpanded: true });
  },

  closeStageDetail() {
    this.setData({ stageExpanded: false });
  },

  dismissNavTip() {
    wx.setStorageSync("mrzz_hasSeenNavTip", true);
    this.setData({ hasSeenNavTip: true });
  },

  goEdit() {
    wx.navigateTo({
      url: "/pages/edit/index",
    });
  },

  goReview() {
    wx.switchTab({
      url: "/pages/review/index",
    });
  },

  goSettings() {
    wx.switchTab({
      url: "/pages/settings/index",
    });
  },
});

