if (!wx.cloud) {
  console.error("当前基础库版本过低，无法使用云开发能力，请升级微信。");
} else {
  wx.cloud.init({
    env: "volproject-3goy0xa42ca022a1",
    traceUser: true,
  });
}

