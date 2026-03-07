/**
 * 分类管理：仅用云数据库 group 集合，按 _openid 隔离（云开发自动注入当前用户）
 * 不依赖云函数，查询时使用占位符 {openid} 由服务端替换为当前用户 openid
 * 文档结构：_openid（系统自动）、customCate、updateTime
 */
require("./cloud");
const db = wx.cloud.database();
const GROUP_COLLECTION = "group";

/**
 * 获取或初始化当前用户的 group 文档
 * 通过 where({ _openid: '{openid}' }) 查询，服务端将 {openid} 替换为当前用户
 * @returns { Promise<{ docId: string, customCate: string[], updateTime?: Date }> }
 */
async function getOrInitGroup() {
  const res = await db
    .collection(GROUP_COLLECTION)
    .where({ _openid: "{openid}" })
    .get();

  if (res.data && res.data.length > 0) {
    const doc = res.data[0];
    return {
      docId: doc._id,
      customCate: Array.isArray(doc.customCate) ? doc.customCate : [],
      updateTime: doc.updateTime,
    };
  }

  const updateTime = new Date();
  const addRes = await db.collection(GROUP_COLLECTION).add({
    data: {
      customCate: [],
      updateTime,
    },
  });

  return {
    docId: addRes._id,
    customCate: [],
    updateTime,
  };
}

/**
 * 更新当前用户的 customCate（通过文档 _id 更新）
 */
async function updateCustomCate(docId, customCate) {
  const updateTime = new Date();
  await db.collection(GROUP_COLLECTION).doc(docId).update({
    data: {
      customCate,
      updateTime,
    },
  });
  return { customCate, updateTime };
}

module.exports = {
  getOrInitGroup,
  updateCustomCate,
  GROUP_COLLECTION,
};
