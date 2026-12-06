/*
 * ZhiBo8RemoveAds response rewriter.
 * API-neutral: only $request.url / $response.body / $done({body}),
 * which Loon (http-response) and Quantumult X (script-response-body) both provide.
 * Logic unchanged from the Loon 7.0.0 plugin (HAR-verified 2026-11-10).
 */

var url = $request.url;
var body = $response.body;

try {
  var data = JSON.parse(body);

  if (url.indexOf("/ios/config/") !== -1) {
    disableMainConfig(data);
    disableProStats(data);
    removeExpertTab(data);
    removeAiTab(data);
    removeGameTab(data);
    removeGameFavorite(data);
  } else if (url.indexOf("/activities/config.php") !== -1) {
    disableActivityConfig(data);
  } else if (url.indexOf("/found/") !== -1 && Array.isArray(data)) {
    data = data.filter(function (section) {
      return section && section.is_game !== true;
    });
  } else if (url.indexOf("guess.qiumibao.com/api/n/rcd") !== -1) {
    emptyGuessFeed(data);
  }

  $done({ body: JSON.stringify(data) });
} catch (error) {
  // Keep the original response if the server changes to a non-JSON format.
  $done({});
}

function disableMainConfig(data) {
  if (data.advert) {
    data.advert.enable = "false";
  }

  var config = data.advert_config;
  if (!config) {
    return;
  }

  config.splash_bk = "disable";
  config.inter_bk = "disable";
  config.pop_bk = "disable";
  config.other_bk = "disable";
  config.is_pre_request = 0;

  if (config.wifi_preloading) {
    config.wifi_preloading.enable = "disable";
  }

  if (Array.isArray(config.activities_config)) {
    config.activities_config.forEach(function (item) {
      item.enable = false;
      if (item.advert_report) {
        item.advert_report.enable = false;
      }
    });
  }
}

function disableActivityConfig(data) {
  if (data.advert_config) {
    data.advert_config.splash_bk = "disable";
    data.advert_config.inter_bk = "disable";
    data.advert_config.cache_pool_config = {};
  }

  if (Array.isArray(data.advert_list)) {
    data.advert_list.forEach(function (item) {
      item.enable = false;
      item.api_pre_enable = false;
      item.content = [];
    });
  }
}

function disableProStats(data) {
  if (data.ziliao && data.ziliao.stats) {
    data.ziliao.stats.show_pro = false;
  }

  if (data.rating && Array.isArray(data.rating.navigation)) {
    data.rating.navigation = data.rating.navigation.filter(function (item) {
      return !item || item.name !== "专业";
    });
  }
}

function removeExpertTab(data) {
  var sections = data.all_sections && data.all_sections.match_sections;
  var labels = sections && sections.labels;

  if (labels) {
    labels.show = withoutExpert(labels.show);
    labels.blacks_disable = withoutExpert(labels.blacks_disable);
  }

  var channels = data.theme && data.theme.config && data.theme.config.channels;
  var matchTheme = channels && channels.match;
  if (matchTheme && Array.isArray(matchTheme.special)) {
    matchTheme.special = matchTheme.special.filter(function (item) {
      return !item || item.label !== "专家";
    });
  }
}

function removeAiTab(data) {
  var sections = data.all_sections && data.all_sections.match_sections;
  var labels = sections && sections.labels;

  if (!labels) {
    return;
  }

  labels.show = withoutLabels(labels.show, ["AI工坊", "AI乐园"]);
  labels.blacks_disable = withoutLabels(labels.blacks_disable, ["AI工坊", "AI乐园"]);

  if (Array.isArray(labels.init)) {
    labels.init = labels.init.filter(function (item) {
      return !item || (item.label !== "AI工坊" && item.label !== "AI乐园");
    });
  }

  if (labels.red_dot && Array.isArray(labels.red_dot.label)) {
    labels.red_dot.label = withoutLabels(labels.red_dot.label, ["AI工坊", "AI乐园"]);
  }

  if (Array.isArray(labels.modify)) {
    labels.modify = labels.modify.filter(function (item) {
      return !item || (
        item.from !== "AI工坊" &&
        item.from !== "AI乐园" &&
        item.to !== "AI乐园"
      );
    });
  }
}

function removeGameTab(data) {
  var sections = data.all_sections && data.all_sections.match_sections;
  var labels = sections && sections.labels;

  if (!labels) {
    return;
  }

  labels.show = withoutLabels(labels.show, ["游戏"]);
  labels.blacks_disable = withoutLabels(labels.blacks_disable, ["游戏"]);
}

function removeGameFavorite(data) {
  var pop = data.blacks && data.blacks.favor_pop;

  if (!pop) {
    return;
  }

  if (Array.isArray(pop.labels)) {
    pop.labels = withoutLabels(pop.labels, ["游戏"]);
  } else if (typeof pop.labels === "string") {
    pop.labels = pop.labels.split(",").filter(function (item) {
      return item.trim() !== "游戏";
    }).join(",");
  }
}

function withoutExpert(items) {
  return withoutLabels(items, ["专家"]);
}

function withoutLabels(items, blocked) {
  if (!Array.isArray(items)) {
    return items;
  }

  return items.filter(function (item) {
    return blocked.indexOf(item) === -1;
  });
}

// 比赛页「专家/精选」Tab 为客户端写死：三组配置开关假设（ep.vip/bd、ep_plan_mode、
// expert 标签+ep_live）均于 2026-12-07 真机证伪，圈X 无法隐藏 Tab 本身，已停止尝试。
// 最终能力边界：Tab 空壳保留，其内容经 emptyGuessFeed 清空。

// 精选/专家页整页内容（折扣 banner + 筛选 + 专家方案列表）由 guess /api/n/rcd 下发，
// 四个子 Tab 对应四种容器：scheme_rcd(推荐) / live_rcd(主播) / plan(计划单) / daily(不中退)。
// 2026-12-07 HAR 实证：scheme_rcd 清空已在设备生效；其余三种容器同结构补齐。
function emptyGuessFeed(data) {
  var d = data && data.data;
  if (!d) {
    return;
  }
  blankStrings(d.banner);
  ["scheme_rcd", "live_rcd", "plan", "daily"].forEach(function (k) {
    var c = d[k];
    if (!c) {
      return;
    }
    if (Array.isArray(c.list)) {
      c.list = [];
    }
    if (typeof c.last_id === "string") {
      c.last_id = "";
    }
    ["banner", "tip_banner", "sub_banner", "sign"].forEach(function (bk) {
      blankStrings(c[bk]);
    });
  });
}

function blankStrings(o) {
  if (!o || typeof o !== "object") {
    return;
  }
  Object.keys(o).forEach(function (k) {
    if (typeof o[k] === "string") {
      o[k] = "";
    } else if (o[k] && typeof o[k] === "object") {
      blankStrings(o[k]);
    }
  });
}
