# 中国地图数据（离线）

本目录的 `china.json` 是从 `china-geojson@1.0.0`（`src/geojson/china.json`）复制而来的
中国省级行政区 GeoJSON（FeatureCollection，35 个要素，含南海诸岛）。

- 上游仓库：https://github.com/antvis/china-geojson
- 许可：MIT
- 用途：列表页图表入口在 `series.type=map` 时渲染离线中国地图（省份按数量通过 visualMap 着色，
  城市按经纬度打点）。**不得改为引用任何在线地图服务**，数据随前端包一起发布。

文件内容未做任何改动；如需升级，请整体替换并同步本说明。
