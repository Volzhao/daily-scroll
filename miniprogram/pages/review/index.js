require("../../utils/cloud");
const db = wx.cloud.database();
const NOTES_COLLECTION = "scroll-review";
const { getOrInitGroup } = require("../../utils/group");

function formatDate(date) {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const CATEGORY_COLORS = {
  finance: "#b8860b",
  law: "#5c4033",
  politics: "#8b4513",
  work: "#6b8e23",
  thoughts: "#8b5a2b",
  custom: "#a0784a",
};

Page({
  data: {
    stats: {
      totalDays: 0,
      streakDays: 0,
      totalCount: 0,
      totalWords: 0,
    },
    heroSlogan: "待君执笔，日日精进",
    list: [],
    filteredList: [],
    filterCategories: [],
    filterCategory: "",
    searchKeyword: "",
  },

  onShow() {
    if (this.getTabBar && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 });
    }
    this.loadData();
  },

  onFilterTap(e) {
    const cat = e.currentTarget.dataset.cat || "";
    this.setData({ filterCategory: cat }, () => this.applyFilter());
  },

  onSearchInput(e) {
    this.setData({ searchKeyword: (e.detail.value || "").trim() }, () => this.applyFilter());
  },

  applyFilter() {
    const { list, filterCategory, searchKeyword } = this.data;
    let filtered = list;
    if (filterCategory) {
      filtered = filtered.filter(
        (item) => (item.category || item.categoryLabel || "") === filterCategory
      );
    }
    if (searchKeyword) {
      const k = searchKeyword.toLowerCase();
      filtered = filtered.filter(
        (item) =>
          (item.title && item.title.toLowerCase().indexOf(k) >= 0) ||
          (item.content && item.content.toLowerCase().indexOf(k) >= 0)
      );
    }
    this.setData({ filteredList: filtered });
  },

  async loadData() {
    wx.showLoading({ title: "加载中...", mask: true });
    try {
      const { customCate } = await getOrInitGroup();
      // 按提交/更新时间倒序展示，最近的奏折排在最前
      const notesRes = await db.collection(NOTES_COLLECTION).orderBy("updatedAt", "desc").get();
      let list = notesRes.data || [];

      const todayStr = formatDate(new Date());
      const dateSet = new Set();
      let totalWords = 0;

      list.forEach((item) => {
        if (item.date) dateSet.add(item.date);
        const words = item.wordCount || (item.content ? item.content.length : 0);
        totalWords += words;
        item.categoryColor = CATEGORY_COLORS[item.category] || "#ae0404";
      });

      const filterCategories = customCate || [];

      let streak = 0;
      const cursor = new Date(todayStr);
      while (true) {
        const d = formatDate(cursor);
        if (dateSet.has(d)) {
          streak += 1;
          cursor.setDate(cursor.getDate() - 1);
        } else break;
      }

      const heroSlogan =
        streak >= 30
          ? "勤政如斯，堪称典范"
          : streak >= 14
            ? "持之以恒，颇有章法"
            : streak >= 7
              ? "再接再厉，勤政可期"
              : streak >= 3
                ? "初见成效，坚持下去"
                : streak >= 1
                  ? "今日已批，明日继续"
                  : "待君执笔，日日精进";

      this.setData(
        {
          stats: {
            totalDays: dateSet.size,
            streakDays: streak,
            totalCount: list.length,
            totalWords,
          },
          heroSlogan,
          list,
          filterCategories,
        },
        () => this.applyFilter()
      );
    } catch (e) {
      console.error("加载历史失败", e);
      wx.showToast({ title: "加载失败，请稍后重试", icon: "none" });
    } finally {
      wx.hideLoading();
    }
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({
      url: `/pages/edit/index?id=${id}`,
    });
  },

  onNoteLongPress(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    wx.showModal({
      title: "删除记录",
      content: "确定删除这条历史奏折吗？此操作不可撤销。",
      confirmColor: "#c84032",
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await db.collection(NOTES_COLLECTION).doc(id).remove();
          wx.showToast({ title: "已删除", icon: "success" });
          // 本地列表中移除该记录并刷新过滤结果
          const list = (this.data.list || []).filter((item) => item._id !== id);
          this.setData({ list }, () => this.applyFilter());
        } catch (err) {
          console.error("删除失败", err);
          wx.showToast({ title: "删除失败，请稍后再试", icon: "none" });
        }
      },
    });
  },
});

