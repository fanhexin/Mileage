# Agent UI Rules

1. **移动端优先（Mobile-first）**：所有页面默认按手机视口（约 375–390 px）设计，采用单列布局、足够大的触控区域，底部主操作可使用 sticky 操作条；宽屏再做渐进增强，而不是反过来。
2. **shadcn/ui 默认样式**：统一使用 shadcn/ui 默认组件与默认 dark（zinc / 黑灰）主题 token；优先使用 `Card / Button / Badge / Input / Label / Progress / Tabs` 等默认样式与 `primary / secondary / muted / border` 语义色，不引入自定义霓虹色、渐变或装饰动画。
3. **图表配色参照 MyWhoosh**：功率曲线等数据可视化不要用纯灰阶，按功率区间着色（恢复/耐力=蓝绿、节奏=绿、阈值=黄橙、VO2max=红、无氧=紫），其余界面元素仍保持 shadcn/ui 默认样式。
