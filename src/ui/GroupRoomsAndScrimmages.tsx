import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../services/apiClient';
import type { CommunityUser, GroupChatRoom, ScrimmageEvent } from '../types';
import { MinimalIllust } from '../components/MinimalIllustrations';

interface GroupRoomsAndScrimmagesProps {
  isVi: boolean;
  user: CommunityUser | null;
  onOpenAuth: () => void;
  onNotify?: (msg: string) => void;
}

export const GroupRoomsAndScrimmages: React.FC<GroupRoomsAndScrimmagesProps> = ({
  isVi,
  user,
  onOpenAuth,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'rooms' | 'scrimmages'>('rooms');
  const [rooms, setRooms] = useState<GroupChatRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomDesc, setNewRoomDesc] = useState('');
  const [msgDraft, setMsgDraft] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  const [events, setEvents] = useState<ScrimmageEvent[]>([]);
  const [creatingEvent, setCreatingEvent] = useState(false);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState('');
  const [evTime, setEvTime] = useState('14:00 – 17:00 (GMT+7)');
  const [evLocation, setEvLocation] = useState('Beta Building · FPT University Đà Nẵng & Online');
  const [evType, setEvType] = useState<'scrimmage' | 'outreach' | 'workshop'>('scrimmage');
  const [evDesc, setEvDesc] = useState('');

  const [activeVideoSlug, setActiveVideoSlug] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [rRes, eRes] = await Promise.all([
        apiClient.getGroupRooms(),
        apiClient.getScrimmageEvents(),
      ]);
      const list = rRes.rooms || [];
      setRooms(list);
      setActiveRoomId((prev) => prev || list[0]?.id || null);
      setEvents(eRes.events || []);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    void loadData();
    const iv = window.setInterval(() => void loadData(), 8000);
    return () => window.clearInterval(iv);
  }, [loadData]);

  const activeRoom = rooms.find((r) => r.id === activeRoomId) ?? rooms[0] ?? null;
  const isStaff = !!user && (user.role === 'admin' || user.isOwner);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || user.role === 'guest') {
      onOpenAuth();
      return;
    }
    if (!newRoomName.trim()) return;
    try {
      const res = await apiClient.createGroupRoom({
        name: newRoomName.trim(),
        description: newRoomDesc.trim(),
      });
      setRooms((prev) => [res.room, ...prev]);
      setActiveRoomId(res.room.id);
      setNewRoomName('');
      setNewRoomDesc('');
      setCreatingRoom(false);
      onNotify?.(isVi ? `Đã tạo phòng "${res.room.name}"` : `Created room "${res.room.name}"`);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Error');
    }
  };

  const handleToggleJoin = async (roomId: string) => {
    if (!user || user.role === 'guest') {
      onOpenAuth();
      return;
    }
    try {
      const res = await apiClient.toggleJoinGroupRoom(roomId);
      setRooms((prev) => prev.map((r) => (r.id === roomId ? res.room : r)));
      onNotify?.(
        res.joined
          ? isVi
            ? 'Đã tham gia phòng chat nhóm!'
            : 'Joined group room!'
          : isVi
            ? 'Đã rời phòng chat nhóm.'
            : 'Left group room.'
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Error');
    }
  };

  const handleSendRoomMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom) return;
    if (!user || user.role === 'guest') {
      onOpenAuth();
      return;
    }
    const text = msgDraft.trim();
    if (!text || sendingMsg) return;
    setSendingMsg(true);
    try {
      const res = await apiClient.sendGroupRoomMessage(activeRoom.id, text);
      setRooms((prev) => prev.map((r) => (r.id === activeRoom.id ? res.room : r)));
      setMsgDraft('');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Error');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleToggleRsvp = async (eventId: string) => {
    if (!user || user.role === 'guest') {
      onOpenAuth();
      return;
    }
    try {
      const res = await apiClient.toggleScrimmageRsvp(eventId);
      setEvents((prev) => prev.map((ev) => (ev.id === eventId ? res.event : ev)));
      onNotify?.(
        res.joined
          ? isVi
            ? 'Đã đăng ký tham gia sự kiện!'
            : 'RSVP confirmed!'
          : isVi
            ? 'Đã hủy đăng ký tham gia.'
            : 'RSVP cancelled.'
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Error');
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim() || !evDate.trim()) return;
    try {
      const res = await apiClient.createScrimmageEvent({
        title: evTitle.trim(),
        date: evDate.trim(),
        time: evTime.trim(),
        location: evLocation.trim(),
        type: evType,
        description: evDesc.trim(),
      });
      setEvents((prev) => [res.event, ...prev]);
      setEvTitle('');
      setEvDate('');
      setEvDesc('');
      setCreatingEvent(false);
      onNotify?.(isVi ? 'Đã thêm lịch giao lưu mới!' : 'New scrimmage event published!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <div className="p-3 sm:p-5 space-y-4">
      {/* Sub-navigation: Group Chat & Video Call vs Scrimmage Schedule */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--line)' }}>
        <div className="inline-flex items-center p-1 rounded-2xl border" style={{ background: 'var(--bg-high)', borderColor: 'var(--line)' }}>
          <button
            type="button"
            onClick={() => setSubTab('rooms')}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold border-0 cursor-pointer transition"
            style={{
              background: subTab === 'rooms' ? 'var(--accent-fill)' : 'transparent',
              color: subTab === 'rooms' ? 'var(--on-accent)' : 'var(--fg-muted)',
            }}
          >
            <MinimalIllust name="chat" size={14} /> {isVi ? `Phòng Chat Nhóm & Video (${rooms.length})` : `Group Chat & Video (${rooms.length})`}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('scrimmages')}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold border-0 cursor-pointer transition"
            style={{
              background: subTab === 'scrimmages' ? 'var(--accent-fill)' : 'transparent',
              color: subTab === 'scrimmages' ? 'var(--on-accent)' : 'var(--fg-muted)',
            }}
          >
            <MinimalIllust name="calendar" size={14} /> {isVi ? `Lịch giao lưu thi đấu (${events.length})` : `Scrimmage Schedule (${events.length})`}
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            setActiveVideoSlug(
              activeRoom?.videoRoomSlug || `F3DN25152-QuickMeet-${Math.floor(Date.now() / 60000)}`
            )
          }
          className="px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition hover:opacity-90"
          style={{
            background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
            borderColor: 'rgba(191, 219, 254, 0.4)',
            color: '#ffffff',
          }}
        >
          <MinimalIllust name="video" size={14} /> {isVi ? 'Gọi Video ngay (Jitsi)' : 'Instant Video Call'}
        </button>
      </div>

      {/* Embedded Jitsi Video Call Modal / Panel */}
      {activeVideoSlug && (
        <div
          className="rounded-2xl overflow-hidden border space-y-0"
          style={{ background: 'var(--bg-high)', borderColor: 'var(--accent)' }}
        >
          <div className="px-4 py-2.5 flex items-center justify-between gap-2 border-b" style={{ borderColor: 'var(--line)' }}>
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-bold truncate" style={{ color: 'var(--fg)' }}>
                <MinimalIllust name="video" size={14} /> Jitsi Meet · {activeVideoSlug}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={`https://meet.jit.si/${encodeURIComponent(activeVideoSlug)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border no-underline"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                {isVi ? 'Mở tab mới ↗' : 'New tab ↗'}
              </a>
              <button
                type="button"
                onClick={() => setActiveVideoSlug(null)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer text-rose-400"
                style={{ background: 'var(--bg-raised)', borderColor: 'rgba(244,63,94,0.35)' }}
              >
                {isVi ? 'Kết thúc' : 'Leave'}
              </button>
            </div>
          </div>
          <iframe
            title={`Jitsi Video Call ${activeVideoSlug}`}
            src={`https://meet.jit.si/${encodeURIComponent(activeVideoSlug)}`}
            allow="camera; microphone; fullscreen; display-capture; autoplay"
            className="w-full h-[380px] sm:h-[440px] border-0 bg-slate-950"
          />
        </div>
      )}

      {/* TAB 1: GROUP CHAT ROOMS */}
      {subTab === 'rooms' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Room Sidebar */}
          <div className="md:col-span-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Danh sách phòng nhóm' : 'Group Rooms'}
              </p>
              <button
                type="button"
                onClick={() => setCreatingRoom((c) => !c)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer"
                style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
              >
                {creatingRoom ? (isVi ? 'Hủy' : 'Cancel') : isVi ? '+ Tạo phòng' : '+ New Room'}
              </button>
            </div>

            {creatingRoom && (
              <form
                onSubmit={handleCreateRoom}
                className="rounded-2xl p-3 border space-y-2"
                style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
              >
                <input
                  type="text"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder={isVi ? 'Tên phòng (VD: Nhóm CAD 3D)...' : 'Room name...'}
                  className="w-full px-3 py-1.5 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                  required
                />
                <input
                  type="text"
                  value={newRoomDesc}
                  onChange={(e) => setNewRoomDesc(e.target.value)}
                  placeholder={isVi ? 'Mô tả ngắn...' : 'Short description...'}
                  className="w-full px-3 py-1.5 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                />
                <button type="submit" className="w-full f3-btn f3-btn-primary text-xs py-1.5">
                  {isVi ? 'Tạo phòng ngay' : 'Create Room'}
                </button>
              </form>
            )}

            <div className="space-y-2">
              {rooms.map((room) => {
                const selected = activeRoom?.id === room.id;
                const joined = !!user && room.memberHandles.includes(user.username);
                return (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => setActiveRoomId(room.id)}
                    className="w-full text-left rounded-2xl p-3 border cursor-pointer transition space-y-1"
                    style={{
                      background: selected ? 'var(--accent-soft)' : 'var(--bg-high)',
                      borderColor: selected ? 'var(--accent)' : 'var(--line)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate" style={{ color: 'var(--fg)' }}>
                        # {room.name}
                      </span>
                      <span className="font-mono text-[10px]" style={{ color: 'var(--fg-faint)' }}>
                        {room.memberHandles.length} <MinimalIllust name="users" size={12} />
                      </span>
                    </div>
                    <p className="text-[11px] line-clamp-2" style={{ color: 'var(--fg-muted)' }}>
                      {room.description}
                    </p>
                    {joined && (
                      <span className="inline-block font-mono text-[10px] text-emerald-400">
                        ✓ {isVi ? 'Đã tham gia' : 'Joined'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Room Chat Area */}
          <div
            className="md:col-span-8 rounded-2xl border flex flex-col min-h-[400px] max-h-[540px] overflow-hidden"
            style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
          >
            {activeRoom ? (
              <>
                <div className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--line)' }}>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold truncate" style={{ color: 'var(--fg)' }}>
                      # {activeRoom.name}
                    </h4>
                    <p className="text-[11px] truncate" style={{ color: 'var(--fg-muted)' }}>
                      {activeRoom.memberHandles.length} {isVi ? 'thành viên' : 'members'} · {activeRoom.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleJoin(activeRoom.id)}
                      className="px-2.5 py-1 rounded-xl text-[11px] font-semibold border cursor-pointer"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                    >
                      {user && activeRoom.memberHandles.includes(user.username)
                        ? isVi
                          ? 'Rời phòng'
                          : 'Leave'
                        : isVi
                          ? 'Tham gia'
                          : 'Join'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveVideoSlug(activeRoom.videoRoomSlug)}
                      className="px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer text-white"
                      style={{ background: '#2563eb', borderColor: '#3b82f6' }}
                    >
                      <MinimalIllust name="video" size={13} /> {isVi ? 'Video Call' : 'Video Call'}
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {activeRoom.messages.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-2xl p-3 border space-y-1"
                      style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold" style={{ color: 'var(--fg)' }}>
                          {m.author}{' '}
                          <span className="font-mono font-normal text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                            @{m.authorHandle}
                          </span>
                        </span>
                        <span className="font-mono text-[10px]" style={{ color: 'var(--fg-faint)' }}>
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--fg)' }}>
                        {m.body}
                      </p>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleSendRoomMsg}
                  className="p-3 border-t flex items-center gap-2"
                  style={{ borderColor: 'var(--line)' }}
                >
                  <input
                    type="text"
                    value={msgDraft}
                    onChange={(e) => setMsgDraft(e.target.value)}
                    placeholder={
                      user && user.role !== 'guest'
                        ? isVi
                          ? `Nhắn vào #${activeRoom.name}...`
                          : `Message #${activeRoom.name}...`
                        : isVi
                          ? 'Đăng nhập để tham gia trò chuyện nhóm...'
                          : 'Sign in to chat in this room...'
                    }
                    className="flex-1 px-3.5 py-2 rounded-xl border text-xs sm:text-sm outline-none"
                    style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                  />
                  <button
                    type="submit"
                    disabled={sendingMsg}
                    className="f3-btn f3-btn-primary text-xs py-2 px-4 shrink-0"
                  >
                    {isVi ? 'Gửi' : 'Send'}
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center p-6 text-xs" style={{ color: 'var(--fg-muted)' }}>
                {isVi ? 'Chọn một phòng chat nhóm bên trái.' : 'Select a group chat room on the left.'}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SCRIMMAGE & OUTREACH SCHEDULE */}
      {subTab === 'scrimmages' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h4 className="text-sm sm:text-base font-bold" style={{ color: 'var(--fg)' }}>
                {isVi ? 'Lịch giao lưu thi đấu & Workshop định kỳ' : 'Recurring Scrimmage & Outreach Schedule'}
              </h4>
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? 'Đăng ký tham gia trực tiếp tại Lab Đà Nẵng hoặc kết nối online qua Jitsi Meet cùng F3DN #25152.'
                  : 'RSVP to join in-person at Da Nang Lab or online via Jitsi Meet with F3DN #25152.'}
              </p>
            </div>
            {isStaff && (
              <button
                type="button"
                onClick={() => setCreatingEvent((c) => !c)}
                className="f3-btn f3-btn-primary text-xs py-1.5 px-3.5"
              >
                {creatingEvent ? (isVi ? 'Hủy' : 'Cancel') : isVi ? '+ Thêm lịch giao lưu' : '+ Add Event'}
              </button>
            )}
          </div>

          {creatingEvent && isStaff && (
            <form
              onSubmit={handleCreateEvent}
              className="rounded-2xl p-4 border space-y-3"
              style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={evTitle}
                  onChange={(e) => setEvTitle(e.target.value)}
                  placeholder={isVi ? 'Tên sự kiện / buổi giao lưu...' : 'Event title...'}
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                  required
                />
                <input
                  type="date"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={evTime}
                  onChange={(e) => setEvTime(e.target.value)}
                  placeholder="14:00 – 17:00"
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                />
                <input
                  type="text"
                  value={evLocation}
                  onChange={(e) => setEvLocation(e.target.value)}
                  placeholder={isVi ? 'Địa điểm...' : 'Location...'}
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                />
                <select
                  value={evType}
                  onChange={(e) =>
                    setEvType(
                      e.target.value === 'outreach' || e.target.value === 'workshop'
                        ? e.target.value
                        : 'scrimmage'
                    )
                  }
                  className="px-3 py-2 rounded-xl border text-xs"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                >
                  <option value="scrimmage">Scrimmage</option>
                  <option value="workshop">Workshop</option>
                  <option value="outreach">Outreach</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={evDesc}
                onChange={(e) => setEvDesc(e.target.value)}
                placeholder={isVi ? 'Mô tả nội dung buổi giao lưu...' : 'Event details...'}
                className="w-full px-3 py-2 rounded-xl border text-xs"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)', color: 'var(--fg)' }}
              />
              <button type="submit" className="f3-btn f3-btn-primary text-xs py-2 px-4">
                {isVi ? 'Đăng lịch giao lưu' : 'Publish Event'}
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 gap-3">
            {events.map((ev) => {
              const joined = !!user && ev.rsvpHandles.includes(user.username);
              return (
                <div
                  key={ev.id}
                  className="rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="px-2 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase"
                        style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        {ev.type}
                      </span>
                      <span className="font-mono text-xs font-semibold" style={{ color: 'var(--fg)' }}>
                        <MinimalIllust name="calendar" size={13} /> {ev.date} · {ev.time}
                      </span>
                    </div>
                    <h5 className="text-sm sm:text-base font-bold" style={{ color: 'var(--fg)' }}>
                      {ev.title}
                    </h5>
                    <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                      <MinimalIllust name="pin" size={13} /> {ev.location}
                    </p>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                      {ev.description}
                    </p>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleRsvp(ev.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                        joined ? 'text-emerald-400' : ''
                      }`}
                      style={{
                        background: joined ? 'rgba(16,185,129,0.14)' : 'var(--accent-fill)',
                        borderColor: joined ? 'rgba(16,185,129,0.4)' : 'var(--accent)',
                        color: joined ? '#34d399' : 'var(--on-accent)',
                      }}
                    >
                      {joined
                        ? isVi
                          ? `✓ Đã đăng ký (${ev.rsvpHandles.length})`
                          : `✓ Joined (${ev.rsvpHandles.length})`
                        : isVi
                          ? `Tham gia (${ev.rsvpHandles.length})`
                          : `RSVP (${ev.rsvpHandles.length})`}
                    </button>
                    {ev.videoRoomSlug && (
                      <button
                        type="button"
                        onClick={() => setActiveVideoSlug(ev.videoRoomSlug!)}
                        className="px-3 py-1.5 rounded-xl text-[11px] font-semibold border cursor-pointer"
                        style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      >
                        <MinimalIllust name="video" size={13} /> {isVi ? 'Vào phòng Video' : 'Join Video'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
