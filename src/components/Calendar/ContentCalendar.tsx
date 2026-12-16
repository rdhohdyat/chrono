import { EventClickArg, EventContentArg, EventDropArg } from '@fullcalendar/core'
import idLocale from '@fullcalendar/core/locales/id'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin, { DateClickArg, DropArg, EventReceiveArg } from '@fullcalendar/interaction'
import listPlugin from '@fullcalendar/list'
import FullCalendar from '@fullcalendar/react'
import timeGridPlugin from '@fullcalendar/timegrid'
import { Check, Film } from 'lucide-react'
import { useMemo } from 'react'
import { ContentPost, PlatformConfig } from '../../types'
import { formatTimeID, getStatusMeta, toMediaUrl } from '../../utils/media'

interface ContentCalendarProps {
  posts: ContentPost[]
  platforms: PlatformConfig[]
  onSelectPost: (post: ContentPost) => void
  onDateClick: (date: Date) => void
  onMovePost: (postId: string, newDate: Date) => void
  onDropInboxFolder: (folderPath: string, dropDate: Date) => void
}

export function ContentCalendar({
  posts,
  platforms,
  onSelectPost,
  onDateClick,
  onMovePost,
  onDropInboxFolder
}: ContentCalendarProps) {
  const events = useMemo(
    () =>
      posts.map((post) => ({
        id: post.id,
        title: post.title,
        start: post.scheduledAt,
        allDay: false,
        extendedProps: { post }
      })),
    [posts]
  )

  const handleEventClick = (arg: EventClickArg): void => {
    const post = arg.event.extendedProps.post as ContentPost | undefined
    if (post) {
      onSelectPost(post)
    }
  }

  const handleDateClick = (arg: DateClickArg): void => {
    const clicked = new Date(arg.date)
    if (arg.allDay) {
      clicked.setHours(18, 0, 0, 0)
    }
    onDateClick(clicked)
  }

  const handleEventDrop = (arg: EventDropArg): void => {
    const post = arg.event.extendedProps.post as ContentPost | undefined
    const nextStart = arg.event.start
    if (!post || !nextStart) {
      arg.revert()
      return
    }

    const updatedDate = new Date(nextStart)
    if (arg.view.type === 'dayGridMonth') {
      const original = new Date(post.scheduledAt)
      updatedDate.setHours(original.getHours(), original.getMinutes(), 0, 0)
    }
    onMovePost(post.id, updatedDate)
  }

  const handleExternalDrop = (info: DropArg): void => {
    const folderPath = info.draggedEl.getAttribute('data-folder-path')
    if (!folderPath) return

    const dropDate = new Date(info.date)
    if (info.allDay) {
      dropDate.setHours(18, 0, 0, 0)
    }
    onDropInboxFolder(folderPath, dropDate)
  }

  const handleEventReceive = (info: EventReceiveArg): void => {
    // Prevent phantom temporary event; real event comes from React state
    info.event.remove()
  }

  const renderEventContent = (eventInfo: EventContentArg) => {
    const post = eventInfo.event.extendedProps.post as ContentPost | undefined
    if (!post) return null

    const statusMeta = getStatusMeta(post.status)
    const enabledPlatforms = platforms.filter((p) => post.platforms[p.id]?.enabled)
    const isListView = eventInfo.view.type.startsWith('list')
    const thumbUrl = post.thumbnailPath ? toMediaUrl(post.thumbnailPath) : ''

    if (isListView) {
      return (
        <div className="flex items-center justify-between gap-3 py-1">
          <div className="flex min-w-0 items-center gap-2.5">
            {thumbUrl ? (
              <img
                src={thumbUrl}
                alt=""
                className="h-7 w-7 shrink-0 rounded-md border border-slate-200 object-cover"
              />
            ) : (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: statusMeta.dot }}
              />
            )}
            <span className="truncate font-semibold text-slate-800">{post.title}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex items-center gap-1">
              {enabledPlatforms.map((platform) => {
                const isPosted = post.platforms[platform.id]?.posted
                return (
                  <span
                    key={platform.id}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10.5px] font-medium text-slate-700"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: platform.color }}
                    />
                    {platform.name}
                    {isPosted && <Check className="h-2.5 w-2.5 text-emerald-600" />}
                  </span>
                )
              })}
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${statusMeta.bg} ${statusMeta.text} ${statusMeta.border}`}
            >
              {statusMeta.label}
            </span>
          </div>
        </div>
      )
    }

    return (
      <div
        className={`group flex w-full items-center gap-1.5 overflow-hidden rounded-lg border px-1.5 py-1 shadow-soft transition hover:shadow-sm ${statusMeta.bg} ${statusMeta.border}`}
        style={{ borderLeftWidth: '3px', borderLeftColor: statusMeta.dot }}
      >
        {thumbUrl && (
          <img
            src={thumbUrl}
            alt=""
            className="h-7 w-7 shrink-0 rounded border border-white/80 object-cover"
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span
              className={`inline-flex items-center gap-1 text-[10.5px] font-bold tabular-nums ${statusMeta.text}`}
            >
              {formatTimeID(post.scheduledAt)}
              {!thumbUrl && post.videoPath && <Film className="h-2.5 w-2.5 opacity-70" />}
            </span>
            {enabledPlatforms.length > 0 && (
              <div className="flex items-center gap-1">
                {enabledPlatforms.map((platform) => {
                  const isPosted = post.platforms[platform.id]?.posted
                  return (
                    <span
                      key={platform.id}
                      title={`${platform.name}${isPosted ? ' (Posted)' : ''}`}
                      className="h-2 w-2 rounded-full ring-1 ring-white"
                      style={{
                        backgroundColor: platform.color,
                        opacity: isPosted ? 0.35 : 1
                      }}
                    />
                  )
                })}
              </div>
            )}
          </div>
          <div className="truncate text-[11.5px] font-semibold leading-snug text-slate-800">
            {post.title}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-slate-50 p-5">
      <div className="flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-soft">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          locale={idLocale}
          height="100%"
          headerToolbar={{
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek'
          }}
          buttonText={{
            today: 'Hari Ini',
            month: 'Bulan',
            week: 'Minggu',
            day: 'Hari',
            list: 'Agenda'
          }}
          editable={true}
          droppable={true}
          selectable={false}
          dayMaxEvents={3}
          eventDisplay="block"
          slotMinTime="05:00:00"
          slotMaxTime="24:00:00"
          nowIndicator={true}
          events={events}
          eventContent={renderEventContent}
          eventClick={handleEventClick}
          dateClick={handleDateClick}
          eventDrop={handleEventDrop}
          drop={handleExternalDrop}
          eventReceive={handleEventReceive}
        />
      </div>
    </div>
  )
}
