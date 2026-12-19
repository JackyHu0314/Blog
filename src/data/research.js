export const research = [
  {
    id: 6,
    title: { zh: '多人视频世界模型研究综述', en: 'A Survey of Multiplayer Video World Models' },
    abstract: {
      zh: '一名玩家放下一块石头，另一名玩家稍后回到原地，还能看见它吗？本文对比 11 项工作，分析联合生成和分布式生成如何让不同视角保持一致，以及现有实验能验证到哪一步。',
      en: 'If one player places a block, will another see it when they return? This survey examines 11 projects to compare how joint and distributed generation keep views consistent and what the experiments actually test.',
    },
    status: '进行中',
    tags: ['World Models', 'Multi-Agent', 'Video Diffusion', 'Survey'],
    // Vite's dev server serves files in public/ by their exact paths.
    link: import.meta.env.DEV
      ? '/surveys/multiplayer-world-models/index.html'
      : '/surveys/multiplayer-world-models/',
  },
  {
    id: 8,
    title: { zh: 'Multics 复现', en: 'Multics Reproduction' },
    abstract: {
      zh: '用官方 4 人权重在 8 张 RTX 5090 上复现多人世界模型 Multics：生成结果、一致性评测、分组与通信消融、转身回看的记忆测试',
      en: 'Reproducing the multiplayer world model Multics with the official 4-player weights on 8 RTX 5090s: generated samples, consistency evaluation, grouping and communication ablations, and a turn-away-and-back memory test.',
    },
    status: '进行中',
    tags: ['World Models', 'Multi-Agent', 'Reproduction', 'Evaluation'],
    link: '/surveys/multics-repro/',
    more: { zh: '看复现结果 →', en: 'See the results →' },
  },
  {
    id: 5,
    title: { zh: 'WAM · 世界动作模型', en: 'WAM · World Action Models' },
    abstract: {
      zh: '关注世界建模与动作策略的结合，学习 WAM 的模型结构、训练方法与闭环推理',
      en: 'Studying how world modeling connects to action policies, from model architecture and training to closed-loop inference',
    },
    status: '兴趣方向',
    tags: ['WAM', 'World Models', 'Robot Learning'],
  },
  {
    id: 7,
    title: { zh: '3D 生成', en: '3D Generation' },
    abstract: {
      zh: '主要关注三维资产的生成方法；mesh、3D Gaussian 等三维表征还在加深理解',
      en: 'Mainly interested in methods for generating 3D assets; still deepening my understanding of representations such as meshes and 3D Gaussians',
    },
    status: '兴趣方向',
    tags: ['3D Generation', 'Mesh', '3D Gaussians'],
  },
  {
    id: 1,
    title: { zh: '强化学习系统学习', en: 'Reinforcement Learning Study' },
    abstract: {
      zh: 'MDP、Actor-Critic、PPO 与 SAC',
      en: 'MDPs, Actor-Critic, PPO, and SAC',
    },
    status: '已完成',
    tags: ['Reinforcement Learning', 'PPO', 'SAC', 'Control'],
  },
  {
    id: 2,
    title: { zh: '深度学习基础', en: 'Deep Learning Foundations' },
    abstract: {
      zh: '完成 CS231n 与 PyTorch 基础项目',
      en: 'Completed CS231n and foundational PyTorch projects',
    },
    status: '已完成',
    tags: ['Deep Learning', 'CS231n', 'PyTorch', 'CNN'],
  },
]
