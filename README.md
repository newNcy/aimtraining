# AimTraining — Sixshot Ultimate (Three.js 3D)

网页版 Aim Lab **Sixshot Ultimate** 风格 3D 瞄准训练。

- Three.js 第一人称场景
- Pointer Lock 鼠标瞄准
- 始终保持 **6** 个橙色球体靶，击杀后立即刷新
- 得分、精准度、反应时间统计

## 运行

ES Module + import map 需要本地服务器（不要直接双击打开）：

```bash
# Python
python -m http.server 8080

# Node
npx --yes serve .
```

浏览器打开 `http://localhost:8080`。

## 操作

| 按键 | 作用 |
|------|------|
| 鼠标移动 | 瞄准（需锁定指针） |
| 左键 | 射击 |
| ESC | 暂停 / 解锁鼠标 |
| R | 重新开始 |

## 设置

- 时长：30 / 60 / 90 / 120 秒
- 靶子大小：小（更接近 Ultimate）/ 中 / 大
- 灵敏度：0.4 – 3.0
- 准星：点 / 十字 / 圆
