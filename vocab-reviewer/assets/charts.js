// ECharts: 每日收集量图表
(function() {
  // renderDailyChart is called from app.js, it needs echarts globally
  window.renderDailyChart = function(items) {
    var el = document.getElementById('dailyChart');
    if (!el) return;

    var chart = echarts.init(el, null, { renderer: 'svg' });

    // 统计每日数据
    var dateCountMap = {};
    var wordCountMap = {};
    var sentenceCountMap = {};

    items.forEach(function(item) {
      dateCountMap[item.date] = (dateCountMap[item.date] || 0) + 1;
      if (item.type === 'word') {
        wordCountMap[item.date] = (wordCountMap[item.date] || 0) + 1;
      } else {
        sentenceCountMap[item.date] = (sentenceCountMap[item.date] || 0) + 1;
      }
    });

    var dates = Object.keys(dateCountMap).sort();
    var totals = dates.map(function(d) { return dateCountMap[d]; });
    var words = dates.map(function(d) { return wordCountMap[d] || 0; });
    var sentences = dates.map(function(d) { return sentenceCountMap[d] || 0; });
    var labels = dates.map(function(d) {
      var parts = d.split('-');
      return parseInt(parts[1]) + '/' + parseInt(parts[2]);
    });

    var style = getComputedStyle(document.documentElement);
    var accent = style.getPropertyValue('--accent').trim();
    var accent2 = style.getPropertyValue('--accent2').trim();
    var accent3 = style.getPropertyValue('--accent3').trim();
    var ink = style.getPropertyValue('--ink').trim();
    var muted = style.getPropertyValue('--muted').trim();
    var rule = style.getPropertyValue('--rule').trim();
    var bg2 = style.getPropertyValue('--bg2').trim();

    var option = {
      animation: false,
      tooltip: {
        trigger: 'axis',
        appendToBody: true,
        backgroundColor: bg2,
        borderColor: rule,
        textStyle: { color: ink, fontSize: 12 },
        axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(108,140,255,0.06)' } }
      },
      legend: {
        top: 0,
        right: 0,
        textStyle: { color: muted, fontSize: 11 },
        itemWidth: 12,
        itemHeight: 8,
        itemGap: 12
      },
      grid: {
        left: 40,
        right: 12,
        top: 36,
        bottom: 28
      },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { color: muted, fontSize: 10, rotate: labels.length > 10 ? 45 : 0 },
        axisLine: { lineStyle: { color: rule } },
        axisTick: { show: false }
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: muted, fontSize: 10 },
        splitLine: { lineStyle: { color: rule, type: 'dashed' } },
        axisLine: { show: false },
        axisTick: { show: false }
      },
      series: [
        {
          name: '单词',
          type: 'bar',
          stack: 'total',
          data: words,
          itemStyle: { color: accent, borderRadius: [0, 0, 2, 2] },
          barMaxWidth: 24
        },
        {
          name: '句子',
          type: 'bar',
          stack: 'total',
          data: sentences,
          itemStyle: { color: accent2, borderRadius: [2, 2, 0, 0] },
          barMaxWidth: 24
        }
      ]
    };

    chart.setOption(option);
    window.addEventListener('resize', function() { chart.resize(); });

    // Store chart reference for potential future updates
    el._chart = chart;
  };
})();
