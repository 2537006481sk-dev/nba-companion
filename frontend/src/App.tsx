import { type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity, BarChart3, CalendarDays, ChevronDown, CircleAlert, ExternalLink,
  Flame, LoaderCircle, MonitorPlay, RefreshCw, Signal, Trophy, Tv2, Users,
} from 'lucide-react'
import type { BoxscoreResponse, Game, PlayByPlayResponse, ScoreboardResponse } from './types'

const STREAM_URL = 'https://www.88kanqiu.cx/match/1/live'
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')

type Tab = 'overview' | 'players' | 'playbyplay'
type MobileTab = 'live' | 'data' | 'events'

async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { headers: { Accept: 'application/json' } })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = body?.detail
    const message = typeof detail === 'string' ? detail : detail?.message || body?.message || `请求失败 (${response.status})`
    throw new Error(message)
  }
  return body as T
}

function formatTime(value?: string) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Shanghai' }).format(date)
}

function periodLabel(period: number) {
  if (!period) return '未开始'
  if (period <= 4) return `第${period}节`
  return `加时${period - 4}`
}

function gameStateLabel(game: Game) {
  if (game.gameStatus === 1) return '未开始'
  if (game.gameStatus === 2) return '进行中'
  if (game.gameStatus === 3) return '已结束'
  return game.gameStatusText || '比赛状态'
}

function TeamMark({ code, large = false }: { code: string; large?: boolean }) {
  const colors: Record<string, string> = {
    LAL: '#f7c64b', GSW: '#4b8bde', BOS: '#52a77b', NYK: '#4d8ed5', MIA: '#ed6464',
    DEN: '#4d8ed5', OKC: '#4b91e7', PHX: '#d77c44', MIL: '#7b77bb', CHI: '#d75d66',
    DAL: '#5a9ad9', HOU: '#d65c61', SAS: '#a7b2c2', PHI: '#588dd7', CLE: '#bc5e68',
  }
  return <div className={`team-mark ${large ? 'team-mark-large' : ''}`} style={{ '--team-color': colors[code] || '#8495ad' } as CSSProperties}>{code.slice(0, 3)}</div>
}

function EmptyState({ title, detail, icon = 'activity' }: { title: string; detail: string; icon?: 'activity' | 'alert' }) {
  return <div className="empty-state">
    {icon === 'alert' ? <CircleAlert size={23} /> : <Activity size={23} />}
    <strong>{title}</strong>
    <span>{detail}</span>
  </div>
}

function Stat({ label, value, home, away }: { label: string; value?: string | number; home?: string | number; away?: string | number }) {
  return <div className="stat-line">
    <span>{away ?? '—'}</span><div className="stat-center"><strong>{value ?? '—'}</strong><small>{label}</small></div><span>{home ?? '—'}</span>
  </div>
}

export default function App() {
  const [scoreboard, setScoreboard] = useState<ScoreboardResponse | null>(null)
  const [scoreError, setScoreError] = useState('')
  const [scoreLoading, setScoreLoading] = useState(true)
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem('nba-selected-game') || '')
  const [boxscore, setBoxscore] = useState<BoxscoreResponse | null>(null)
  const [boxError, setBoxError] = useState('')
  const [plays, setPlays] = useState<PlayByPlayResponse | null>(null)
  const [playError, setPlayError] = useState('')
  const [tab, setTab] = useState<Tab>('overview')
  const [mobileTab, setMobileTab] = useState<MobileTab>('live')
  const [streamMode, setStreamMode] = useState<'embed' | 'external'>('embed')
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null)
  const [manualRefreshing, setManualRefreshing] = useState(false)

  const games = scoreboard?.games || []
  const selectedGame = useMemo(() => games.find((game) => game.gameId === selectedId) || games[0] || null, [games, selectedId])
  const liveCount = games.filter((game) => game.gameStatus === 2).length

  const loadScoreboard = useCallback(async (quiet = false) => {
    if (!quiet) setScoreLoading(true)
    try {
      const data = await apiGet<ScoreboardResponse>('/api/scoreboard')
      setScoreboard(data)
      setScoreError('')
      setLastRefresh(new Date())
      if (data.games.length > 0) {
        const preferred = data.games.find((game) => game.gameId === selectedId) || data.games.find((game) => game.gameStatus === 2) || data.games[0]
        setSelectedId(preferred.gameId)
        localStorage.setItem('nba-selected-game', preferred.gameId)
      }
    } catch (error) {
      setScoreError(error instanceof Error ? error.message : '获取赛程失败')
    } finally {
      setScoreLoading(false)
    }
  }, [selectedId])

  const loadGameDetails = useCallback(async (gameId: string, quiet = false) => {
    if (!gameId) return
    try {
      const data = await apiGet<BoxscoreResponse>(`/api/games/${gameId}/boxscore`)
      setBoxscore(data)
      setBoxError('')
    } catch (error) {
      setBoxError(error instanceof Error ? error.message : '球员数据加载失败')
      if (!quiet) setBoxscore(null)
    }
    try {
      const data = await apiGet<PlayByPlayResponse>(`/api/games/${gameId}/playbyplay`)
      setPlays(data)
      setPlayError('')
    } catch (error) {
      setPlayError(error instanceof Error ? error.message : '文字直播加载失败')
      if (!quiet) setPlays(null)
    }
  }, [])

  useEffect(() => { void loadScoreboard() }, [loadScoreboard])
  useEffect(() => {
    const timer = window.setInterval(() => { void loadScoreboard(true) }, 15000)
    return () => window.clearInterval(timer)
  }, [loadScoreboard])
  useEffect(() => {
    if (!selectedGame?.gameId) return
    void loadGameDetails(selectedGame.gameId)
    const timer = window.setInterval(() => { void loadGameDetails(selectedGame.gameId, true) }, selectedGame.gameStatus === 3 ? 60000 : 8000)
    return () => window.clearInterval(timer)
  }, [selectedGame?.gameId, selectedGame?.gameStatus, loadGameDetails])

  const chooseGame = (gameId: string) => {
    setSelectedId(gameId)
    localStorage.setItem('nba-selected-game', gameId)
    setBoxscore(null)
    setPlays(null)
    setBoxError('')
    setPlayError('')
  }

  const manualRefresh = async () => {
    setManualRefreshing(true)
    await loadScoreboard(true)
    if (selectedGame) await loadGameDetails(selectedGame.gameId, true)
    setManualRefreshing(false)
  }

  const openStream = () => window.open(STREAM_URL, '_blank', 'noopener,noreferrer')
  const activeBox = boxscore?.gameId === selectedGame?.gameId ? boxscore : null
  const activePlays = plays?.gameId === selectedGame?.gameId ? plays : null
  const notStarted = selectedGame?.gameStatus === 1

  const renderPlayers = () => {
    if (boxError && !activeBox) return notStarted
      ? <EmptyState title="比赛尚未开始" detail="NBA 官方在本场开赛后才会发布球员技术统计，开赛后这里会自动出现。" />
      : <EmptyState title="球员数据暂不可用" detail={boxError} icon="alert" />
    if (!activeBox) return <EmptyState title="正在加载球员数据" detail="正在从 NBA Live CDN 获取本场技术统计。" />
    const teams = [activeBox.awayTeam, activeBox.homeTeam]
    return <div className="player-tables">
      {teams.map((team) => <section className="team-table" key={team.teamTricode}>
        <div className="table-title"><span className="mini-team-code">{team.teamTricode}</span><strong>{team.teamName}</strong><span className="table-team-score">{team.score}</span></div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>球员</th><th>时间</th><th>得分</th><th>篮板</th><th>助攻</th><th>抢断</th><th>盖帽</th><th>失误</th><th>投篮</th><th>三分</th><th>罚球</th><th>+/−</th></tr></thead>
            <tbody>{team.players.filter((player) => player.played || player.points || player.minutes).map((player) => <tr key={`${team.teamTricode}-${player.personId || player.name}`}>
              <td className="player-name"><span>{player.name}</span>{player.starter && <em>首发</em>}</td><td>{player.minutes || '—'}</td><td className="points-cell">{player.points}</td><td>{player.rebounds}</td><td>{player.assists}</td><td>{player.steals}</td><td>{player.blocks}</td><td>{player.turnovers}</td><td>{player.fg}</td><td>{player.threePt}</td><td>{player.ft}</td><td>{player.plusMinus ?? '—'}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>)}
      <p className="muted-note">球员姓名按 NBA 数据源返回；部分姓名可能暂未提供中文译名。数据更新：{formatTime(activeBox.updatedAt)}</p>
    </div>
  }

  const renderPlayByPlay = () => {
    if (playError && !activePlays) return notStarted
      ? <EmptyState title="比赛尚未开始" detail="文字直播将在本场开赛后逐回合更新。" />
      : <EmptyState title="文字直播暂不可用" detail={playError} icon="alert" />
    if (!activePlays) return <EmptyState title="正在加载比赛事件" detail="比赛事件通常会随官方数据更新而刷新。" />
    if (activePlays.events.length === 0) return <EmptyState title="暂无比赛事件" detail="比赛尚未开始，或数据源暂未发布事件。" />
    return <div className="event-list">
      {[...activePlays.events].reverse().slice(0, 90).map((event, index) => <div className="event-row" key={`${event.actionNumber ?? index}-${index}`}>
        <div className="event-time"><b>{event.clock || '—'}</b><small>{periodLabel(event.period || 0)}</small></div>
        <div className="event-body"><span>{event.teamTricode || 'NBA'}</span><p>{event.description}</p>{event.playerName && <small>{event.playerName}</small>}</div>
        <div className="event-score">{event.scoreAway ?? '—'}<i>:</i>{event.scoreHome ?? '—'}</div>
      </div>)}
      <p className="muted-note">显示最近 90 条事件 · 更新时间：{formatTime(activePlays.updatedAt)}</p>
    </div>
  }

  const renderOverview = () => {
    if (boxError && !activeBox) return notStarted
      ? <EmptyState title="比赛尚未开始" detail="开赛后这里会显示双方球队技术统计对比。" />
      : <EmptyState title="比赛统计暂不可用" detail={boxError} icon="alert" />
    if (!activeBox) return <EmptyState title="等待比赛数据" detail="选择比赛后，将在这里展示双方球队统计。" />
    const away = activeBox.awayTeam
    const home = activeBox.homeTeam
    const as = away.statistics
    const hs = home.statistics
    return <div className="overview-stats">
      <div className="stat-team-head"><span>{away.teamName}</span><span>球队对比</span><span>{home.teamName}</span></div>
      <Stat label="得分" away={away.score} home={home.score} />
      <Stat label="投篮命中" away={as.fg} home={hs.fg} />
      <Stat label="三分命中" away={as.threePt} home={hs.threePt} />
      <Stat label="罚球命中" away={as.ft} home={hs.ft} />
      <Stat label="篮板" away={as.rebounds} home={hs.rebounds} />
      <Stat label="助攻" away={as.assists} home={hs.assists} />
      <Stat label="抢断" away={as.steals} home={hs.steals} />
      <Stat label="盖帽" away={as.blocks} home={hs.blocks} />
      <Stat label="失误" away={as.turnovers} home={hs.turnovers} />
      <div className="muted-note">数据更新时间：{formatTime(activeBox.updatedAt)}</div>
    </div>
  }

  const renderMatchCard = () => selectedGame ? <div className="selected-match-card">
    <div className="selected-label"><span className={selectedGame.gameStatus === 2 ? 'live-dot' : 'status-dot'}/>{gameStateLabel(selectedGame)} · {selectedGame.gameStatus === 2 ? `${periodLabel(selectedGame.period)} ${selectedGame.gameClock || ''}` : selectedGame.gameStatus === 1 ? formatTime(selectedGame.gameTimeUTC) : '比赛结束'}</div>
    <div className="match-score">
      <div className="score-team"><TeamMark code={selectedGame.awayTeam.teamTricode} large/><strong>{selectedGame.awayTeam.teamName}</strong><small>{selectedGame.awayTeam.wins ?? '—'}胜 {selectedGame.awayTeam.losses ?? '—'}负</small></div>
      <div className="score-middle"><div><b>{selectedGame.awayTeam.score}</b><i>:</i><b>{selectedGame.homeTeam.score}</b></div><small>{selectedGame.gameStatus === 1 ? '即将开始' : selectedGame.gameStatusText}</small></div>
      <div className="score-team"><TeamMark code={selectedGame.homeTeam.teamTricode} large/><strong>{selectedGame.homeTeam.teamName}</strong><small>{selectedGame.homeTeam.wins ?? '—'}胜 {selectedGame.homeTeam.losses ?? '—'}负</small></div>
    </div>
    <div className="period-score"><span>节次比分</span><div>{[1, 2, 3, 4].map((period) => <div key={period}><small>Q{period}</small><b>{selectedGame.awayTeam.periods?.find((p) => p.period === period)?.score ?? '—'}</b><b>{selectedGame.homeTeam.periods?.find((p) => p.period === period)?.score ?? '—'}</b></div>)}</div></div>
  </div> : null

  const renderDataPanel = () => <div className="data-card">
    <div className="card-heading">
      <div><span className="eyebrow">LIVE DATA</span><h2>比赛数据</h2></div>
      <span className="updated-label"><span className="live-dot"/>自动更新</span>
    </div>
    <div className="data-tabs">
      <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}><BarChart3 size={15}/>球队对比</button>
      <button className={tab === 'players' ? 'active' : ''} onClick={() => setTab('players')}><Users size={15}/>球员数据</button>
      <button className={tab === 'playbyplay' ? 'active' : ''} onClick={() => setTab('playbyplay')}><Activity size={15}/>文字直播</button>
    </div>
    <div className="data-content">
      {tab === 'overview' && renderOverview()}
      {tab === 'players' && renderPlayers()}
      {tab === 'playbyplay' && renderPlayByPlay()}
    </div>
  </div>

  const renderScoreboard = () => <div className="score-strip">
    <div className="score-strip-title"><CalendarDays size={16}/><span>今日赛程</span><b>{games.length}</b><div className="grow"/><span className="live-summary"><span className="live-dot"/>{liveCount} 场进行中</span></div>
    {scoreLoading && games.length === 0 ? <div className="score-loading"><LoaderCircle className="spin" size={18}/>正在获取 NBA 赛程…</div> : scoreError && games.length === 0 ? <div className="score-error"><CircleAlert size={17}/><div><strong>赛程数据连接失败</strong><span>{scoreError}</span></div><button onClick={() => void loadScoreboard()}><RefreshCw size={14}/>重试</button></div> : games.length === 0 ? <EmptyState title="今天暂无可显示的比赛" detail="NBA 当日赛程为空，或官方数据源暂未更新。"/> : <div className="game-scroller">
      {games.map((game) => <button key={game.gameId} className={`game-chip ${selectedGame?.gameId === game.gameId ? 'selected' : ''}`} onClick={() => chooseGame(game.gameId)}>
        <div className="chip-state">{game.gameStatus === 2 ? <><span className="live-dot"/> LIVE · {periodLabel(game.period)}</> : game.gameStatus === 3 ? 'FINAL' : formatTime(game.gameTimeUTC)}</div>
        <div className="chip-team"><TeamMark code={game.awayTeam.teamTricode}/><span>{game.awayTeam.teamName}</span><b>{game.gameStatus ? game.awayTeam.score : '—'}</b></div>
        <div className="chip-team"><TeamMark code={game.homeTeam.teamTricode}/><span>{game.homeTeam.teamName}</span><b>{game.gameStatus ? game.homeTeam.score : '—'}</b></div>
      </button>)}
    </div>}
  </div>

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-icon"><Trophy size={20}/></div><div><strong>NBA <span>LIVE</span></strong><small>观赛中心</small></div></div>
      <nav className="desktop-nav"><a className="nav-active" href="#live">观赛中心</a><a href="#schedule">今日赛程</a><a href="#stats">比赛数据</a></nav>
      <div className="topbar-actions"><span className="connection"><span className="live-dot"/>数据自动刷新</span><button className="icon-button" title="刷新数据" onClick={() => void manualRefresh()} disabled={manualRefreshing}>{manualRefreshing ? <LoaderCircle className="spin" size={17}/> : <RefreshCw size={17}/>}</button></div>
    </header>

    <main className="page-content">
      <section className="page-intro">
        <div><div className="eyebrow"><span className="eyebrow-line"/> BASKETBALL · LIVE COMPANION</div><h1>把比赛看得更<span>透彻</span>。</h1><p>直播、实时比分、球员表现与每一次关键回合，都在一个页面里。</p></div>
        <div className="date-pill"><CalendarDays size={15}/>{scoreboard?.date || new Date().toISOString().slice(0, 10)}<span>NBA 比赛日</span></div>
      </section>

      <div id="schedule">{renderScoreboard()}</div>

      <div className="mobile-match-wrap">{renderMatchCard()}</div>

      <section id="live" className="watch-layout">
        <div className={`stream-card ${mobileTab !== 'live' ? 'mobile-hidden' : ''}`}>
          <div className="stream-heading"><div className="stream-title"><div className="stream-icon"><Tv2 size={17}/></div><div><strong>比赛直播</strong><small>88 看球 · 第三方直播入口</small></div></div><div className="stream-actions"><span className="source-pill"><Signal size={13}/> 外部信号</span><button className="stream-open" onClick={openStream}><ExternalLink size={14}/>浏览器打开</button></div></div>
          <div className="stream-frame-wrap">
            {streamMode === 'embed' ? <iframe title="88看球 NBA 直播" src={STREAM_URL} allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen referrerPolicy="no-referrer-when-downgrade" /> : <div className="external-placeholder"><div className="external-art"><MonitorPlay size={42}/></div><h3>已切换到外部观看模式</h3><p>88 看球会在新标签页中打开。返回此页面即可继续查看实时比赛数据。</p><button className="primary-button" onClick={openStream}><ExternalLink size={16}/>打开 88 看球</button></div>}
          </div>
          <div className="stream-footer"><span><CircleAlert size={14}/>若画面空白或提示拒绝连接，通常是第三方网站不允许嵌入。</span><button onClick={() => setStreamMode(streamMode === 'embed' ? 'external' : 'embed')}>{streamMode === 'embed' ? '切换外部模式' : '尝试内嵌模式'} <ChevronDown size={13}/></button></div>
          <div className="stream-match-note">当前数据比赛：<b>{selectedGame ? `${selectedGame.awayTeam.teamName} vs ${selectedGame.homeTeam.teamName}` : '尚未选择比赛'}</b><span>直播网站内的比赛和信号源需自行选择并核对。</span></div>
        </div>

        <div id="stats" className={`desktop-data ${mobileTab !== 'data' && mobileTab !== 'events' ? '' : 'mobile-hidden'}`}>
          {renderMatchCard()}
          {renderDataPanel()}
        </div>
      </section>

      <div className="mobile-data-view">
        {mobileTab === 'data' && <div className="mobile-card">{renderDataPanel()}</div>}
        {mobileTab === 'events' && <div className="mobile-card"><div className="card-heading"><div><span className="eyebrow">PLAY BY PLAY</span><h2>文字直播</h2></div></div>{renderPlayByPlay()}</div>}
      </div>

      <section className="bottom-info"><div><Flame size={16}/><span>专注比赛本身</span><small>数据来自 NBA Live CDN，第三方直播由原网站提供。</small></div><span className="refresh-meta">{lastRefresh ? `数据检查于 ${lastRefresh.toLocaleTimeString('zh-CN', { hour12: false })}` : '等待数据连接'} · {scoreboard?.cached ? '缓存数据' : '自动刷新'}</span></section>
      {scoreError && games.length > 0 && <div className="soft-warning"><CircleAlert size={14}/>{scoreError} · 正在保留上一次成功获取的数据。</div>}
    </main>

    <nav className="mobile-bottom-nav">
      <button className={mobileTab === 'live' ? 'active' : ''} onClick={() => setMobileTab('live')}><MonitorPlay size={18}/><span>直播</span></button>
      <button className={mobileTab === 'data' ? 'active' : ''} onClick={() => { setMobileTab('data'); setTab('overview') }}><BarChart3 size={18}/><span>数据</span></button>
      <button className={mobileTab === 'events' ? 'active' : ''} onClick={() => setMobileTab('events')}><Activity size={18}/><span>文字直播</span></button>
    </nav>
  </div>
}
