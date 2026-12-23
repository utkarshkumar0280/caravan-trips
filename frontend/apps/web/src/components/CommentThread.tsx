import { useState } from 'react'
import { MessageCircle, Pencil, Send, Trash2, X } from 'lucide-react'
import type { Comment, CommentTarget } from '../types/trip'
import { relativeTime } from '../lib/dates'
import { rowKey } from '../store/useTripData'
import { useCommentBook, useThread } from './CommentBook'
import { PersonAvatar } from './ui/Avatar'
import { Button } from './ui/Button'
import { TextArea } from './ui/Field'
import { cx } from '../lib/cx'

const QUICK_REACTIONS = ['👍', '🔥', '❄️', '😂', '👀']

interface CommentThreadProps {
  targetType: CommentTarget
  targetId: string
  placeholder?: string
  /** Collapses behind a "N comments" button. Used inside dense day cards. */
  collapsible?: boolean
  className?: string
}

export function CommentThread({
  targetType,
  targetId,
  placeholder = 'Add your view for the others...',
  collapsible = false,
  className,
}: CommentThreadProps) {
  const comments = useThread(targetType, targetId)
  const [open, setOpen] = useState(!collapsible)

  if (collapsible && !open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-alpine-700 hover:text-alpine-900 dark:text-alpine-300 dark:hover:text-alpine-100"
      >
        <MessageCircle size={14} />
        {comments.length === 0
          ? 'Add a comment'
          : `${comments.length} comment${comments.length === 1 ? '' : 's'}`}
      </button>
    )
  }

  return (
    <div className={cx('space-y-3', className)}>
      {collapsible ? (
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <MessageCircle size={14} />
            Comments
          </span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Hide comments"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      {comments.length > 0 ? (
        <ul className="space-y-3">
          {comments.map((comment) => (
            <CommentRow key={rowKey(comment.id)} comment={comment} />
          ))}
        </ul>
      ) : null}

      <CommentComposer targetType={targetType} targetId={targetId} placeholder={placeholder} />
    </div>
  )
}

function CommentComposer({
  targetType,
  targetId,
  placeholder,
}: {
  targetType: CommentTarget
  targetId: string
  placeholder: string
}) {
  const { me, person, add } = useCommentBook()
  const [text, setText] = useState('')

  const submit = () => {
    if (!text.trim()) return
    add(targetType, targetId, text)
    setText('')
  }

  return (
    <div className="flex items-start gap-2">
      <PersonAvatar person={person(me)} size="sm" />
      <div className="min-w-0 flex-1">
        <TextArea
          rows={2}
          value={text}
          placeholder={placeholder}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault()
              submit()
            }
          }}
        />
        <div className="mt-1.5 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">Posting as {person(me).shortName}</span>
          <Button
            size="sm"
            variant="primary"
            icon={<Send size={13} />}
            onClick={submit}
            disabled={!text.trim()}
          >
            Post
          </Button>
        </div>
      </div>
    </div>
  )
}

function CommentRow({ comment }: { comment: Comment }) {
  const { me, person, canRemove, edit, remove, react } = useCommentBook()
  const [draft, setDraft] = useState<string | null>(null)

  const author = person(comment.authorId)
  const isMine = comment.authorId === me

  return (
    <li className="flex items-start gap-2">
      <PersonAvatar person={author} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="rounded-xl rounded-tl-sm bg-alpine-50 px-3 py-2 dark:bg-slate-800">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-sm font-semibold" style={{ color: author.color }}>
              {author.shortName}
            </span>
            <span className="text-[11px] text-slate-400">
              {relativeTime(comment.createdAt)}
              {comment.editedAt ? ' · edited' : ''}
            </span>
          </div>

          {draft === null ? (
            <p className="mt-0.5 text-sm whitespace-pre-wrap text-slate-700 dark:text-slate-200">
              {comment.text}
            </p>
          ) : (
            <div className="mt-1.5 space-y-1.5">
              <TextArea rows={2} value={draft} onChange={(event) => setDraft(event.target.value)} />
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    edit(comment, draft)
                    setDraft(null)
                  }}
                >
                  Save
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-1">
          {Object.entries(comment.reactions).map(([emoji, who]) => (
            <button
              key={emoji}
              type="button"
              onClick={() => react(comment, emoji)}
              title={who.map((id) => person(id).shortName).join(', ')}
              className={cx(
                'rounded-full border px-1.5 py-0.5 text-[11px] transition',
                who.includes(me)
                  ? 'border-alpine-400 bg-alpine-100 dark:border-alpine-600 dark:bg-alpine-900/50'
                  : 'border-transparent bg-slate-100 hover:border-alpine-300 dark:bg-slate-800',
              )}
            >
              {emoji} {who.length}
            </button>
          ))}

          <details className="group relative">
            <summary className="cursor-pointer list-none rounded-full px-1.5 py-0.5 text-[11px] text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800">
              React
            </summary>
            <div className="absolute z-10 mt-1 flex gap-0.5 rounded-full border border-alpine-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="rounded-full px-1 text-sm hover:bg-alpine-100 dark:hover:bg-slate-800"
                  onClick={(event) => {
                    react(comment, emoji)
                    event.currentTarget.closest('details')?.removeAttribute('open')
                  }}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </details>

          {isMine && draft === null ? (
            <button
              type="button"
              onClick={() => setDraft(comment.text)}
              className="rounded-full p-1 text-slate-400 hover:text-alpine-700 dark:hover:text-alpine-300"
              aria-label="Edit comment"
            >
              <Pencil size={12} />
            </button>
          ) : null}
          {canRemove(comment) && draft === null ? (
            <button
              type="button"
              onClick={() => remove(comment)}
              className="rounded-full p-1 text-slate-400 hover:text-red-600"
              aria-label="Delete comment"
            >
              <Trash2 size={12} />
            </button>
          ) : null}
        </div>
      </div>
    </li>
  )
}
