require("../../utils/cloud");
const { requestTaifuComment } = require("../../utils/ai");
const { getOrInitGroup, updateCustomCate } = require("../../utils/group");

const db = wx.cloud.database();
const NOTES_COLLECTION = "scroll-review";

function buildCategories(customCate) {
  const list = (customCate || []).map((name) => ({ value: "custom", label: name }));
  list.push({ value: "custom", label: "自定义" });
  return list;
}

const LOADING_MESSAGES = ["太傅正展卷批阅…"];

function formatDate(date) {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, "0");
  const d = `${date.getDate()}`.padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseCommentSections(text) {
  if (!text || !text.trim()) return [];
  const sections = [];
  const regex = /【([^】]+)】([\s\S]*?)(?=【|$)/g;
  let m;
  while ((m = regex.exec(text)) !== null) {
    const title = m[1];
    const content = (m[2] || "").trim();
    if (content) sections.push({ title: "【" + title + "】", content });
  }
  return sections;
}

Page({
  data: {
    groupDocId: "",
    categories: buildCategories([]),
    categoryIndex: 0,
    titleOrLink: "",
    content: "",
    aiComment: "",
    aiCommentSections: [],
    isSubmitting: false,
    noteId: "",
    loadingMessage: LOADING_MESSAGES[0],
    showCustomModal: false,
    customLabelInput: "",
    sourceTypes: [
      { value: "mp", label: "公众号文章" },
      { value: "web", label: "网页站点" },
      { value: "thought", label: "随想" },
    ],
    sourceTypeIndex: 0,
  },

  async onLoad(options) {
    await this.loadGroupCategories();
    const { id } = options || {};
    if (id) {
      this.setData({ noteId: id });
      this.loadNote(id);
    } else {
      this.loadDraft();
    }
  },

  async loadGroupCategories() {
    try {
      const { docId, customCate } = await getOrInitGroup();
      const categories = buildCategories(customCate);
      this.setData({ groupDocId: docId, categories });
    } catch (e) {
      console.error("加载分类失败", e);
      this.setData({ categories: buildCategories([]) });
    }
  },

  async loadNote(id) {
    try {
      wx.showLoading({ title: "载入中...", mask: true });
      const res = await db.collection(NOTES_COLLECTION).doc(id).get();
      const note = res.data;
      if (!note) return;

      const noteLabel = note.category || note.categoryLabel || "";
      let { categories, groupDocId } = this.data;
      if (noteLabel && !categories.some((c) => c.label === noteLabel) && groupDocId) {
        const customCate = categories.filter((c) => c.label !== "自定义").map((c) => c.label);
        if (!customCate.includes(noteLabel)) customCate.push(noteLabel);
        try {
          await updateCustomCate(groupDocId, customCate);
        } catch (_) {}
        categories = buildCategories(customCate);
        this.setData({ categories });
      }
      let idx = categories.findIndex((c) => c.label === noteLabel);
      if (idx < 0) idx = 0;

      const aiCommentSections = note.aiComment ? parseCommentSections(note.aiComment) : [];
      this.setData({
        categoryIndex: idx,
        titleOrLink: note.title || note.sourceLink || "",
        content: note.content || "",
        aiComment: note.aiComment || "",
        aiCommentSections,
      });
    } catch (e) {
      console.error("载入奏折失败", e);
      wx.showToast({
        title: "载入失败，请返回重试",
        icon: "none",
      });
    } finally {
      wx.hideLoading();
    }
  },

  onCategoryTap(e) {
    this.setData({ categoryIndex: e.currentTarget.dataset.index });
  },

  onCategoryLongPress(e) {
    const index = e.currentTarget.dataset.index;
    const { categories, groupDocId, categoryIndex } = this.data;
    const item = categories[index];
    if (!item || item.label === "自定义") return;
    if (!groupDocId) {
      wx.showToast({ title: "数据加载中，请稍后再试", icon: "none" });
      return;
    }
    wx.showModal({
      title: "删除类别",
      content: `确定删除板块「${item.label}」？历史奏折不会被删除，仅不再展示该分类。`,
      success: async (res) => {
        if (!res.confirm) return;
        const customCate = categories
          .filter((c) => c.label !== "自定义" && c.label !== item.label)
          .map((c) => c.label);
        try {
          await updateCustomCate(groupDocId, customCate);
          const next = buildCategories(customCate);
          let nextIndex = categoryIndex;
          if (!next[nextIndex] || next[nextIndex].label === item.label) {
            nextIndex = 0;
          }
          this.setData({
            categories: next,
            categoryIndex: nextIndex,
          });
          wx.showToast({ title: "已删除该板块", icon: "success" });
        } catch (err) {
          console.error("删除分类失败", err);
          wx.showToast({ title: "删除失败，请稍后再试", icon: "none" });
        }
      },
    });
  },

  onCustomCategoryTap() {
    this.setData({ showCustomModal: true, customLabelInput: "" });
  },

  closeCustomModal() {
    this.setData({ showCustomModal: false, customLabelInput: "" });
  },

  onCustomLabelInput(e) {
    this.setData({ customLabelInput: (e.detail.value || "").trim() });
  },

  async confirmCustomCategory() {
    const name = this.data.customLabelInput.trim();
    if (!name) {
      wx.showToast({ title: "名称不能为空", icon: "none" });
      return;
    }
    if (name.length > 8) {
      wx.showToast({ title: "不超过8个字", icon: "none" });
      return;
    }
    const { groupDocId, categories } = this.data;
    if (!groupDocId) {
      wx.showToast({ title: "请稍候再试", icon: "none" });
      return;
    }
    const customCate = categories.filter((c) => c.label !== "自定义").map((c) => c.label);
    if (customCate.includes(name)) {
      wx.showToast({ title: "板块名称已存在", icon: "none" });
      return;
    }
    try {
      await updateCustomCate(groupDocId, [...customCate, name]);
      const next = buildCategories([...customCate, name]);
      const idx = next.findIndex((c) => c.label === name);
      this.setData({
        categories: next,
        categoryIndex: idx >= 0 ? idx : 0,
        showCustomModal: false,
        customLabelInput: "",
      });
      wx.showToast({ title: "添加成功", icon: "success" });
    } catch (e) {
      console.error("添加失败", e);
      wx.showToast({ title: "添加失败，请重试", icon: "none" });
    }
  },

  onSourceTypeTap(e) {
    const index = e.currentTarget.dataset.index;
    this.setData({
      sourceTypeIndex: index,
    });
  },

  onTitleInput(e) {
    this.setData({
      titleOrLink: e.detail.value || "",
    });
  },

  loadDraft() {
    try {
      const draft = wx.getStorageSync("mrzz_draft");
      if (!draft) return;
      this.setData({
        categoryIndex: draft.categoryIndex != null ? draft.categoryIndex : 0,
        sourceTypeIndex: draft.sourceTypeIndex || 0,
        titleOrLink: draft.titleOrLink || "",
        content: draft.content || "",
      });
      if (draft.content && draft.content.trim()) {
        wx.showToast({ title: "继续撰写", icon: "none", duration: 1500 });
      }
    } catch (e) {
      console.error("载入草稿失败", e);
    }
  },

  onSaveDraft() {
    const { categoryIndex, sourceTypeIndex, titleOrLink, content } = this.data;
    try {
      wx.setStorageSync("mrzz_draft", {
        categoryIndex,
        sourceTypeIndex,
        titleOrLink,
        content,
      });
      wx.showToast({
        title: "已暂存此折",
        icon: "success",
      });
    } catch (e) {
      console.error("保存草稿失败", e);
      wx.showToast({
        title: "草稿保存失败",
        icon: "none",
      });
    }
  },

  onContentInput(e) {
    this.setData({
      content: e.detail.value || "",
    });
  },

  async onSubmit() {
    if (this.data.isSubmitting) return;

    const {
      titleOrLink,
      content,
      categories,
      categoryIndex,
      noteId,
      sourceTypes,
      sourceTypeIndex,
    } =
      this.data;

    if (!content || !content.trim()) {
      wx.showToast({
        title: "请先写一点奏折内容",
        icon: "none",
      });
      return;
    }
    const category = categories[categoryIndex];
    const categoryLabel = category ? category.label : "";
    if (!categoryLabel || categoryLabel === "自定义") {
      wx.showToast({
        title: "请先添加并选择奏折类别",
        icon: "none",
      });
      return;
    }

    const loadingMessage = LOADING_MESSAGES[Math.floor(Math.random() * LOADING_MESSAGES.length)];
    this.setData({
      isSubmitting: true,
      aiComment: "",
      aiCommentSections: [],
      loadingMessage,
    });
    wx.showLoading({ title: loadingMessage, mask: true });

    try {
      const now = new Date();
      const dateStr = formatDate(now);
      const words = content.length;
      const sourceType =
        sourceTypes[sourceTypeIndex]?.value || sourceTypes[0].value;

      let docId = noteId;

      // 1. 新建或更新记录为“未点评”
      if (docId) {
        await db
          .collection(NOTES_COLLECTION)
          .doc(docId)
          .update({
            data: {
              date: dateStr,
              title: titleOrLink,
              sourceLink: titleOrLink.startsWith("http") ? titleOrLink : "",
              sourceType,
              category: categoryLabel,
              categoryLabel: categoryLabel,
              content,
              wordCount: words,
              aiComment: "",
              aiModel: "hunyuan-turbos-latest",
              status: "submitted",
              updatedAt: now,
            },
          });
      } else {
        const addRes = await db.collection(NOTES_COLLECTION).add({
          data: {
            date: dateStr,
            title: titleOrLink,
            sourceLink: titleOrLink.startsWith("http") ? titleOrLink : "",
            sourceType,
            category: categoryLabel,
            categoryLabel: categoryLabel,
            content,
            wordCount: words,
            aiComment: "",
            aiModel: "hunyuan-turbos-latest",
            status: "submitted",
            createdAt: now,
            updatedAt: now,
          },
        });
        docId = addRes._id;
        this.setData({ noteId: docId });
      }

      // 2. 调用太傅点评
      const userContent = `标题或链接：${titleOrLink || "（无）"}\n\n奏折正文：\n${content}`;
      const comment = await requestTaifuComment(userContent);

      // 3. 更新记录中的点评结果
      await db
        .collection(NOTES_COLLECTION)
        .doc(docId)
        .update({
          data: {
            aiComment: comment,
            status: "commented",
            updatedAt: new Date(),
          },
        });

      const aiCommentSections = parseCommentSections(comment);
      this.setData({
        aiComment: comment,
        aiCommentSections,
      });

      // 提交并点评成功后，清除本地草稿，下次进入从空白开始
      try {
        wx.removeStorageSync("mrzz_draft");
      } catch (e) {
        console.error("清理草稿失败", e);
      }

      wx.showToast({ title: "太傅点评已呈", icon: "success" });
      wx.vibrateShort && wx.vibrateShort({ type: "light" });
    } catch (e) {
      console.error("提交或点评失败", e);
      wx.showToast({
        title: "太傅今日公务繁忙，请稍后再请",
        icon: "none",
        duration: 3000,
      });
    } finally {
      wx.hideLoading();
      this.setData({ isSubmitting: false });
    }
  },

  onRebatch() {
    if (this.data.isSubmitting) return;
    const todayStr = formatDate(new Date());
    const key = "mrzz_rebatch_" + todayStr;
    const count = wx.getStorageSync(key) || 0;
    if (count >= 3) {
      wx.showToast({
        title: "今日重批已达 3 次，明日再请太傅",
        icon: "none",
        duration: 3000,
      });
      return;
    }
    const { content, titleOrLink, noteId } = this.data;
    if (!content || !content.trim()) {
      wx.showToast({ title: "请先写奏章内容", icon: "none" });
      return;
    }
    this.setData({ isSubmitting: true });
    wx.showLoading({ title: "太傅重批中…", mask: true });
    const userContent = `标题或链接：${titleOrLink || "（无）"}\n\n奏折正文：\n${content}`;
    requestTaifuComment(userContent)
      .then((comment) => {
        wx.setStorageSync(key, count + 1);
        if (noteId) {
          db.collection(NOTES_COLLECTION)
            .doc(noteId)
            .update({
              data: {
                aiComment: comment,
                status: "commented",
                updatedAt: new Date(),
              },
            });
        }
        const aiCommentSections = parseCommentSections(comment);
        this.setData({
          aiComment: comment,
          aiCommentSections,
        });
        wx.showToast({ title: "太傅重批已呈", icon: "success" });
      })
      .catch((e) => {
        console.error(e);
        wx.showToast({ title: "太傅暂无法重批，请稍后再试", icon: "none" });
      })
      .finally(() => {
        wx.hideLoading();
        this.setData({ isSubmitting: false });
      });
  },
});

