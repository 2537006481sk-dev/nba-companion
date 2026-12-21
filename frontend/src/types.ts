export type Team = {
  teamId?: number | string
  teamTricode: string
  teamName: string
  teamNameEn?: string
  score: number
  wins?: number
  losses?: number
  periods?: Array<{ period: number; score: number }>
}

export type Game = {
  gameId: string
  gameStatus: number
  gameStatusText: string
  period: number
  gameClock: string
  gameTimeUTC?: string
  homeTeam: Team
  awayTeam: Team
}

export type ScoreboardResponse = {
  status: string
  date: string
  games: Game[]
  source: string
  updatedAt: string
  cached?: boolean
}

export type Player = {
  personId?: number
  name: string
  nameEn?: string
  jerseyNum: string
  position: string
  starter: boolean
  played: boolean
  onCourt?: boolean
  minutes: string
  points: number
  rebounds: number
  assists: number
  steals: number
  blocks: number
  turnovers: number
  fouls: number
  fg: string
  fgPct?: number
  threePt: string
  threePtPct?: number
  ft: string
  plusMinus?: number
}

export type BoxTeam = {
  teamId?: number
  teamTricode: string
  teamName: string
  score: number
  statistics: Record<string, number | string>
  players: Player[]
}

export type BoxscoreResponse = {
  status: string
  gameId: string
  gameStatus?: number
  gameStatusText?: string
  period?: number
  gameClock?: string
  homeTeam: BoxTeam
  awayTeam: BoxTeam
  updatedAt: string
  cached?: boolean
}

export type PlayEvent = {
  actionNumber?: number
  period?: number
  clock: string
  description: string
  playerName?: string
  teamTricode?: string
  scoreHome?: string | number
  scoreAway?: string | number
  actionType?: string
}

export type PlayByPlayResponse = {
  status: string
  gameId: string
  events: PlayEvent[]
  updatedAt: string
  cached?: boolean
}
