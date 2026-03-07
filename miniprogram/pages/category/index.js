require("../../utils/cloud");
const { getOrInitGroup, updateCustomCate } = require("../../utils/group");

Page({
  data: {
    groupDocId: "",
    customCate: [],
    inputName: "",
  },

  async onLoad() {
    await this.loadGroup();
  },

  async loadGroup() {
    try {
      wx.showLoading({ title: "加载中...", mask: true });
      const { docId, customCate } = await getOrInitGroup();
      this.setData({ groupDocId: docId, customCate });
    } catch (e) {
      console.error("加载板块失败", e);
      wx.showToast({
        title: "加载失败，请重试",
        icon: "none",
      });
    } finally {
      wx.hideLoading();
    }
  },

  onInputName(e) {
    this.setData({ inputName: (e.detail.value || "").trim() });
  },

  async onAddCategory() {
    const name = this.data.inputName.trim();
    if (!name) {
      wx.showToast({ title: "名称不能为空", icon: "none" });
      return;
    }
    if (name.length > 8) {
      wx.showToast({ title: "板块名称不超过8个字", icon: "none" });
      return;
    }
    const { customCate } = this.data;
    if (customCate.indexOf(name) >= 0) {
      wx.showToast({ title: "板块名称已存在", icon: "none" });
      return;
    }
    try {
      const nextCate = [...customCate, name];
      await updateCustomCate(this.data.groupDocId, nextCate);
      this.setData({ customCate: nextCate, inputName: "" });
      wx.showToast({ title: "添加成功", icon: "success" });
    } catch (e) {
      console.error("添加失败", e);
      wx.showToast({ title: "添加失败，请重试", icon: "none" });
    }
  },

  onDeleteCategory(e) {
    const name = e.currentTarget.dataset.name;
    if (!name) return;
    wx.showModal({
      title: "确认删除",
      content: `确定删除板块「${name}」？`,
      success: async (res) => {
        if (!res.confirm) return;
        const { groupDocId, customCate } = this.data;
        const nextCate = customCate.filter((item) => item !== name);
        try {
          await updateCustomCate(groupDocId, nextCate);
          this.setData({ customCate: nextCate });
          wx.showToast({ title: "删除成功", icon: "success" });
        } catch (err) {
          console.error("删除失败", err);
          wx.showToast({ title: "删除失败，请重试", icon: "none" });
        }
      },
    });
  },

  onSelectCategory(e) {
    const name = e.currentTarget.dataset.name;
    if (!name) return;
    wx.navigateTo({
      url: `/pages/edit/index?category=${encodeURIComponent(name)}`,
    });
  },
});
