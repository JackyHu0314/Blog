export const research = [
  {
    id: 6,
    title: { zh: '多人世界模型 · 11 篇综述', en: 'Multiplayer World Models · A Survey of 11 Papers' },
    abstract: {
      zh: '几个玩家各自操作、每人一路第一人称画面的世界模型。按联合生成与分布式两条路线读 11 篇：训练流程、结构细节、评测口径和选微调底座。',
      en: 'World models where several players act at once and each sees a first-person view. Eleven papers read by route, joint versus distributed generation: training pipeline, architecture details, evaluation, and which one to fine-tune.',
    },
    status: '进行中',
    tags: ['World Models', 'Multi-Agent', 'Video Diffusion', 'Survey'],
    link: '/surveys/multiplayer-world-models/',
  },
  {
    id: 5,
    title: { zh: 'WAM · 世界动作模型', en: 'WAM · World Action Models' },
    abstract: {
      zh: '关注世界建模与动作策略的结合，学习 WAM 的模型结构、训练方法与闭环推理。',
      en: 'Studying how world modeling connects to action policies, from model architecture and training to closed-loop inference.',
    },
    status: '进行中',
    tags: ['WAM', 'World Models', 'Robot Learning'],
  },
  {
    id: 3,
    title: { zh: 'VLA · 视觉语言动作模型', en: 'VLA · Vision-Language-Action Models' },
    abstract: {
      zh: '学习视觉与语言条件下的动作策略，关注示范、交互历史与上下文学习在机器人策略中的作用。',
      en: 'Exploring vision- and language-conditioned action policies, with an interest in demonstrations, interaction history, and in-context learning.',
    },
    status: '进行中',
    tags: ['VLA', 'Robot ICL', 'Multimodal Policies'],
  },
  {
    id: 4,
    title: { zh: '后续学习计划', en: 'Future Study Plan' },
    abstract: {
      zh: '继续学习模仿学习、机器人仿真与策略评测，将论文阅读连接到代码实践。',
      en: 'Further study in imitation learning, robot simulation, and policy evaluation, connecting paper reading with implementation.',
    },
    status: '规划中',
    tags: ['Imitation Learning', 'Simulation', 'Policy Evaluation', 'Engineering'],
  },
  {
    id: 1,
    title: { zh: '强化学习系统学习', en: 'Reinforcement Learning Study' },
    abstract: {
      zh: 'MDP、Actor-Critic、PPO 与 SAC。',
      en: 'MDPs, Actor-Critic, PPO, and SAC.',
    },
    status: '进行中',
    tags: ['Reinforcement Learning', 'PPO', 'SAC', 'Control'],
  },
  {
    id: 2,
    title: { zh: '深度学习基础', en: 'Deep Learning Foundations' },
    abstract: {
      zh: '完成 CS231n 与 PyTorch 基础项目。',
      en: 'Completed CS231n and foundational PyTorch projects.',
    },
    status: '已完成',
    tags: ['Deep Learning', 'CS231n', 'PyTorch', 'CNN'],
  },
]
