Component({
  data: {
    selected: 0,
    list: [
      {
        pagePath: "pages/home/index",
        text: "批阅奏折"
      },
      {
        pagePath: "pages/review/index",
        text: "历史复盘"
      },
      {
        pagePath: "pages/settings/index",
        text: "设置"
      }
    ]
  },

  methods: {
    onTap(e) {
      const index = e.currentTarget.dataset.index;
      const item = this.data.list[index];
      if (!item) return;

      const url = "/" + item.pagePath;
      this.setData({ selected: index });
      wx.switchTab({ url });
    }
  }
});

