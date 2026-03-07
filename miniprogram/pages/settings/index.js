Page({
  data: {
    dailyTargetCount: 1,
    dailyTargetWords: "",
    countryName: "",
  },

  onShow() {
    if (this.getTabBar && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 });
    }
    const settings = wx.getStorageSync("mrzz_settings") || {};
    this.setData({
      dailyTargetCount: settings.dailyTargetCount || 1,
      dailyTargetWords: settings.dailyTargetWords || "",
      countryName: settings.countryName || "",
    });
  },

  onCountryInput(e) {
    this.setData({
      countryName: (e.detail.value || "").trim(),
    });
  },

  onCountInput(e) {
    const value = parseInt(e.detail.value || "0", 10);
    this.setData({
      dailyTargetCount: value || 0,
    });
  },

  onWordsInput(e) {
    const value = parseInt(e.detail.value || "0", 10);
    this.setData({
      dailyTargetWords: value || "",
    });
  },

  onSave() {
    const { dailyTargetCount, dailyTargetWords, countryName } = this.data;
    const settings = {
      dailyTargetCount: dailyTargetCount || 0,
      dailyTargetWords: dailyTargetWords || 0,
      countryName: (countryName || "").trim(),
    };
    wx.setStorageSync("mrzz_settings", settings);
    wx.showToast({
      title: "已阅存",
      icon: "success",
    });
  },
});

