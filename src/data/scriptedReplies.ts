export type SceneId = 'scene01' | 'scene02' | 'scene03';

export interface ScriptedReply {
  text: string;
  waitRangeMs?: [number, number];
  imageUrl?: string;
  imageDelayRangeMs?: [number, number];
}

export interface DialogueScene {
  id: SceneId;
  buttonLabel: string;
  label: string;
  type: string;
  replies: ScriptedReply[];
  statusUpdates?: string[];
  generationDurationMs?: number;
  finalReply?: ScriptedReply;
  waitingTags?: string[];
}

export const dialogueScenes: Record<SceneId, DialogueScene> = {
  scene01: {
    id: 'scene01',
    buttonLabel: 'SCENE 01  文本对话',
    label: '文本对话',
    type: 'text_dialogue',
    replies: [
      {
        text: "雨后的归途，是一场城市肌理与个体感知之间的温柔协商。潮湿的空气在街巷之间缓慢流动，路面的积水折射出被黄昏稀释后的光线，行人的脚步在空间中生成细微而连续的节奏。此刻，回家不再只是地理意义上的位移，而成为一种从外部世界向内在秩序回收的过程。"
      },
      {
        text: "好的，我将参考汪曾祺式的生活气息来重写：雨后的路，像一卷被岁月轻轻展开的旧宣纸。小巷深处，菜摊静默如古老的渡口，水洼中盛着天光，鞋底踏过人间的潮湿。"
      },
      {
        text: "雨停了一会儿，裤脚有点湿，路边有人收摊，楼道里有潮味。天已经暗了，楼道灯亮着。"
      },
      {
        text: "傍晚那阵雨停得很快。回去的时候，路边修车铺的人正往里搬东西，地上还有没干的水印。有人在楼下甩伞，铁门开开合合，一股潮潮的味道从楼道里冒出来。我摸了摸口袋里的钥匙，忽然觉得今天过得有点慢。"
      }
    ]
  },
  scene02: {
    id: 'scene02',
    buttonLabel: 'SCENE 02  生图等待停滞',
    label: '生图等待停滞',
    type: 'image_generation_waiting',
    generationDurationMs: 40000,
    statusUpdates: [
      '正在解析你的提示词并锁定画面主体。',
      '正在建立构图骨架与景深层级。',
      '正在渲染人物姿态与服装细节。'
    ],
    waitingTags: [
      'WAITING',
      'GENERATING',
      'IMAGE_BUILD',
      'PROMPT_PARSE',
      'STYLE_LOCK',
      'RENDERING',
      'LATENT_STEP',
      'BUFFERING',
      'QUEUE_ACTIVE',
      'NODE_ADD'
    ],
    replies: [
      {
        text: "我正在为你生成图片，请稍等。我会先整理构图、主体和整体色调。",
        waitRangeMs: [5000, 8000]
      },
      {
        text: "我会把画面设定为：黄昏室内场景、窗外下雨、暖色台灯、女孩坐在床边，整体偏柔和治愈风格。正在继续细化细节，请稍等。",
        waitRangeMs: [3000, 5000]
      },
      {
        text: "图片设定完成：一个温暖的小房间，窗外下着雨，女孩穿着浅色毛衣坐在床边，房间里有暖黄灯光、植物、书和柔软被子，整体为日系治愈插画风，适合作为壁纸或头像参考。",
        waitRangeMs: [2000, 4000]
      }
    ],
    finalReply: {
      text: "图片生成完成：黄昏室内、窗外雨景、暖黄台灯与床边女孩的治愈系插画已输出。",
      imageUrl: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='960' height='540' viewBox='0 0 960 540'><defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'><stop offset='0%' stop-color='%23393a4e'/><stop offset='100%' stop-color='%23c58a54'/></linearGradient></defs><rect width='960' height='540' fill='url(%23g)'/><rect x='120' y='90' width='300' height='220' rx='8' fill='rgba(30,40,60,0.55)' stroke='rgba(200,220,255,0.35)'/><line x1='130' y1='130' x2='410' y2='280' stroke='rgba(190,220,255,0.3)' stroke-width='2'/><circle cx='760' cy='140' r='40' fill='rgba(255,220,150,0.45)'/><rect x='540' y='250' width='220' height='130' rx='18' fill='rgba(255,228,180,0.25)'/><rect x='575' y='330' width='150' height='26' rx='10' fill='rgba(245,230,210,0.35)'/><text x='80' y='480' fill='rgba(255,255,255,0.92)' font-size='30' font-family='monospace'>IMAGE PREVIEW // RAINY ROOM</text></svg>"
    }
  },
  scene03: {
    id: 'scene03',
    buttonLabel: 'SCENE 03  顺畅推进',
    label: '顺畅推进',
    type: 'smooth_progress',
    waitingTags: [
      'PROMPT_ACCEPTED',
      'GOAL_ALIGNED',
      'REFINE',
      'CONFIRM',
      'NEXT_STEP',
      'TASK_PROGRESS',
      'LOW_FRICTION',
      'ACCEPTED'
    ],
    replies: [
      {
        text: '好的，我会生成一张治愈系雨天房间插画：画面以温暖的小房间为主体，窗外有雨，女孩坐在窗边，室内有柔和台灯、书本和植物，整体保持安静、温暖、适合做壁纸的氛围。',
        waitRangeMs: [500, 1200],
        imageUrl: 'https://picsum.photos/seed/scene03-rain-room-1/960/540',
        imageDelayRangeMs: [2500, 4000]
      },
      {
        text: '明白，我会把画面调整得更干净一些：减少多余装饰，保留窗外雨景、女孩、暖光和房间细节，让构图更简洁，视觉中心更集中。',
        waitRangeMs: [500, 1000],
        imageUrl: 'https://picsum.photos/seed/scene03-rain-room-2/960/540',
        imageDelayRangeMs: [3000, 4500]
      },
      {
        text: '可以，我会继续沿着这个方向细化：整体保持日系治愈插画风，色调偏暖，窗外雨景更柔和，女孩的姿态更自然，画面适合作为安静、温暖的壁纸参考。',
        waitRangeMs: [500, 1000],
        imageUrl: 'https://picsum.photos/seed/scene03-rain-room-3/960/540',
        imageDelayRangeMs: [2500, 4000]
      }
    ]
  }
};

export const defaultSceneId: SceneId = 'scene01';
