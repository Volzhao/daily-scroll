if (!wx.cloud) {
  console.error("当前基础库版本过低，无法使用云能力，请升级微信版本。");
} else {
  // 确保在任何页面调用云 API 之前完成初始化
  wx.cloud.init({
    env: "volproject-3goy0xa42ca022a1",
    traceUser: true,
  });
}

App({
  onLaunch() {
    // 这里可以按需添加其他启动逻辑
  },
});

