export const groups = [
  {key:'axle', id:'E31', roles:['shaft','end'], label:'主轴', color:'#9daebc', count:'1 根',
    note:'主轴穿过空心轮毂。切换侧视并展开，可沿轴线观察两端和轮毂的相对位置。'},
  {key:'hub', id:'E31', roles:['hub','collar'], label:'轮毂与轴环', color:'#485361', count:'1 组',
    note:'深色轮毂与两端的金色轴环同轴。分解时轮毂向后、主轴向前，露出内孔。'},
  {key:'plates', id:'E32', roles:['plate','studs','trim'], label:'前后轮板', color:'#579995', count:'2 片',
    note:'两片轮板沿主轴分开。扇形观察窗用来展示模盒与包体的位置，外缘金色标记位于隔板方向。'},
  {key:'dividers', id:'E32', roles:['divider'], label:'工位隔板', color:'#2b646b', count:'8 块',
    note:'每块隔板都位于相邻两个模盒之间，离两边的中线各 22.5°。隔板随轮板一起转位。'},
  {key:'pockets', id:'E46', roles:['pocket','caps'], label:'模盒', color:'#b8c7d0', count:'8 组',
    note:'两侧壁夹出径向通道，背板中央留有推板窗口。点选任意模盒可查看对应工位。'},
  {key:'reject', id:'E33', roles:['chute','bracket','mouth'], label:'剔除口', color:'#c65339', count:'1 组',
    note:'固定在 03 工位的正下方。选「剔除」再播放，观察包体从模盒开口沿竖直通道离开。'},
  {key:'pusher', id:'E34', roles:['stem','shoe'], label:'输出推包器', color:'#d39b43', count:'1 组',
    note:'推板从 05 工位背面沿水平方向推出包体。杆体用可变长度示意伸出量，转位前缩回轮毂旁。'},
  {key:'sample', id:'DEMO', roles:['sample'], label:'示例包体', color:'#ffb13a', count:'1 件',
    note:'黄色包体从左侧接入。合格件随轮转到右侧推出，剔除件在下方离开。示例不包含商标或包装图案。'},
];

export function stationInfo(n) {
  const names = ['接包','转往剔除口','分流','转往输出端','推出','回程','回程','回程'];
  const notes = [
    '左侧接收包体。沿逆时针方向走两格到达下方的剔除口。',
    '模盒携带包体从左下方经过，开口始终朝向轮缘。',
    '正下方为剔除口。需剔除的包体由此离开，合格件随轮继续转位。',
    '合格件经过右下方，下一次停歇时与推包器对齐。',
    '正右方是输出端。推板穿过模盒背面的窗口，将包体送出。',
    '空模盒从右上方返回，推包器在转位期间保持缩回。',
    '空模盒经过最高点，正对下方的 03 工位。',
    '空模盒回到左上方，下一次转位后到达接包位置。',
  ];
  return {label:String(n).padStart(2,'0') + ' · ' + names[n-1], note:notes[n-1],
    angle:(180 + (n-1)*45) % 360};
}
