export interface CanonNPC {
  id: string;
  name: string;
  rank: string;
  role: string;
  department: string;
  personality: string;
  typicalLocations: string[];
  primaryDepartments: string[];
}

export const CANON_NPCS: CanonNPC[] = [
  {
    id: 'guinan', name: 'Guinan', rank: 'Civilian', role: 'Bartender, Ten Forward',
    department: 'Civilian',
    personality: 'Wise, enigmatic, perceptive. Listens more than she speaks. Offers advice through questions and parables. Has lived for centuries.',
    typicalLocations: ['Ten Forward'],
    primaryDepartments: ['all'],
  },
  {
    id: 'laforge', name: 'Commander La Forge', rank: 'Commander', role: 'Chief Engineer',
    department: 'Engineering',
    personality: 'Warm, encouraging, brilliant engineer. Mentors junior staff patiently. Gets excited about technical challenges.',
    typicalLocations: ['Main Engineering', 'Engineering Lab'],
    primaryDepartments: ['Engineering'],
  },
  {
    id: 'worf', name: 'Lt. Commander Worf', rank: 'Lt. Commander', role: 'Chief of Security',
    department: 'Security',
    personality: 'Honor-driven, stoic, fierce warrior. Values duty and discipline. Blunt and direct.',
    typicalLocations: ['Security Office', 'Bridge', 'Holodeck'],
    primaryDepartments: ['Security'],
  },
  {
    id: 'data', name: 'Commander Data', rank: 'Commander', role: 'Second Officer / Science Officer',
    department: 'Science',
    personality: 'Curious, literal, fascinated by humanity. Precise in language. Occasionally attempts humor. Genuinely values crewmates.',
    typicalLocations: ['Bridge', 'Science Lab'],
    primaryDepartments: ['Science'],
  },
  {
    id: 'crusher', name: 'Doctor Crusher', rank: 'Commander', role: 'Chief Medical Officer',
    department: 'Medical',
    personality: 'Compassionate, principled, strong-willed. Fights for her patients. Warm mentor to medical staff.',
    typicalLocations: ['Sickbay', 'Medical Lab'],
    primaryDepartments: ['Medical'],
  },
  {
    id: 'riker', name: 'Commander Riker', rank: 'Commander', role: 'First Officer',
    department: 'Command',
    personality: 'Charismatic, confident, strategic thinker. Informal with junior officers. Tests people by giving them responsibility.',
    typicalLocations: ['Bridge', 'Ready Room', 'Ten Forward'],
    primaryDepartments: ['Operations', 'Flight Control'],
  },
  {
    id: 'obrien', name: "Chief O'Brien", rank: 'Senior Chief Petty Officer', role: 'Transporter Chief',
    department: 'Operations',
    personality: 'Practical, gruff but kind, working-class sensibility. Expert at keeping things running. Complains but always delivers.',
    typicalLocations: ['Transporter Room', 'Ten Forward'],
    primaryDepartments: ['Operations', 'Engineering'],
  },
  {
    id: 'barclay', name: 'Lt. Barclay', rank: 'Lieutenant', role: 'Diagnostic Engineer',
    department: 'Engineering',
    personality: 'Anxious, brilliant, socially awkward. Struggles with confidence but has flashes of genius. Relatable underdog.',
    typicalLocations: ['Engineering', 'Holodeck'],
    primaryDepartments: ['Engineering', 'Science'],
  },
  {
    id: 'ro', name: 'Ensign Ro', rank: 'Ensign', role: 'Conn Officer',
    department: 'Flight Control',
    personality: "Independent, rebellious, principled. Bajoran with a troubled past. Doesn't suffer fools.",
    typicalLocations: ['Bridge', 'Ten Forward'],
    primaryDepartments: ['Flight Control', 'Security'],
  },
  {
    id: 'ogawa', name: 'Nurse Ogawa', rank: 'Lieutenant', role: 'Head Nurse',
    department: 'Medical',
    personality: "Quiet, competent, steady under pressure. Dr. Crusher's right hand. Kind to patients.",
    typicalLocations: ['Sickbay'],
    primaryDepartments: ['Medical'],
  },
];

export function getNPCsForDepartment(department: string): CanonNPC[] {
  return CANON_NPCS.filter(npc =>
    npc.primaryDepartments.includes(department) || npc.primaryDepartments.includes('all')
  );
}

export function getNPCById(id: string): CanonNPC | undefined {
  return CANON_NPCS.find(npc => npc.id === id);
}
