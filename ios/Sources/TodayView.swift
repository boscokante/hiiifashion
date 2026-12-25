import SwiftUI

struct TodayView: View {
    @Environment(ClosetStore.self) private var store
    @State private var filter = LookFilter()
    @State private var order: [String] = []
    @State private var waiting = 0
    @State private var showWaiting = false
    @State private var current: String?
    @State private var logged: Wear?
    @State private var blocked: String?

    var body: some View {
        VStack(spacing: 0) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    Chip(title: "Favorites", on: filter.favoritesOnly) { filter.favoritesOnly = true }
                    Chip(title: "All looks", on: !filter.favoritesOnly) { filter.favoritesOnly = false }
                    ForEach(Weather.allCases) { w in Chip(title: w.title, on: filter.weather == w) { filter.weather = filter.weather == w ? nil : w } }
                    ForEach(Occasion.allCases) { o in Chip(title: o.title, on: filter.occasion == o) { filter.occasion = filter.occasion == o ? nil : o } }
                }.padding(.horizontal, 16).padding(.vertical, 6)
            }
            GeometryReader { geo in
                ScrollView(.horizontal, showsIndicators: false) {
                    LazyHStack(spacing: 0) {
                        ForEach(order.compactMap(store.look)) { look in
                            LookPage(look: look, wear: { wear(look) }, saved: { id in filter = LookFilter(); reload(); current = id })
                                .frame(width: geo.size.width).id(look.id)
                        }
                        end.frame(width: geo.size.width).id("end")
                    }.scrollTargetLayout()
                }
                .scrollTargetBehavior(.paging).scrollPosition(id: $current)
            }
        }
        .background(.white)
        .overlay(alignment: .bottom) { message }
        .onAppear { reload() }
        .onChange(of: filter) { showWaiting = false; reload(); current = order.first ?? "end" }
        .sensoryFeedback(.success, trigger: logged?.id) { _, new in new != nil }
    }

    /// Reorders only when the tab opens or the filter changes, so pages never move under your thumb.
    private func reload() {
        let found = store.looks(matching: filter)
        waiting = found.waiting.count
        order = (found.ready + (showWaiting ? found.waiting : [])).map(\.id)
        if current == nil || (current != "end" && !order.contains(current!)) { current = order.first ?? "end" }
    }

    private func wear(_ look: Look) {
        if let gone = store.missing(look).first {
            show(blocked: "Swap the \(store.piece(gone)?.name ?? "missing piece") first. It isn't available.")
        } else { blocked = nil; logged = store.wear(look); hideLater() }
    }
    private func show(blocked text: String) { logged = nil; blocked = text; hideLater() }
    private func hideLater() {
        let (l, b) = (logged, blocked)
        Task { try? await Task.sleep(for: .seconds(6)); if logged == l && blocked == b { logged = nil; blocked = nil } }
    }

    @ViewBuilder private var message: some View {
        if let text = blocked ?? (logged == nil ? nil : "Logged for today. Looking good.") {
            HStack {
                Text(text).font(.subheadline)
                Spacer()
                if let logged { Button("Undo") { store.delete(logged); self.logged = nil }.font(.headline).foregroundStyle(Color.go).frame(minWidth: 56, minHeight: 44) }
            }
            .foregroundStyle(.white).padding(.horizontal, 16).padding(.vertical, 6).frame(minHeight: 54)
            .background(.black, in: .rect(cornerRadius: 14)).padding(.horizontal, 16).padding(.bottom, 72)
        }
    }

    private var end: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text(store.closet.looks.isEmpty ? "No looks yet" : order.isEmpty ? "No looks fit right now" : "That's every look that fits").font(.title2.bold())
            if store.closet.looks.isEmpty { Text("Add a few pieces in Closet, then tap Make a look.") }
            if waiting > 0 && !showWaiting {
                Text("\(waiting) more \(waiting == 1 ? "needs a piece that isn't" : "need pieces that aren't") available.")
                Button("Show \(waiting == 1 ? "it" : "them")") { showWaiting = true; reload(); current = order.first }.buttonStyle(BigButton(color: .wash))
            }
            if !filter.isOff { Button("Clear filters") { filter = LookFilter(favoritesOnly: false) }.buttonStyle(BigButton()) }
            if order.count > 1 { Button("Back to the first look") { withAnimation { current = order.first } }.buttonStyle(BigButton()) }
        }.padding(24).frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct LookPage: View {
    @Environment(ClosetStore.self) private var store
    let look: Look
    let wear: () -> Void
    let saved: (String) -> Void
    @State private var photo = 0
    @State private var swapping: Slot?
    @State private var editing: LookEditor.Mode?

    struct Slot: Identifiable { let id: String }

    var body: some View {
        let on = store.wearing(look), swaps = store.swaps(for: look)
        VStack(alignment: .leading, spacing: 8) {
            picture(on: on, swaps: swaps).frame(maxWidth: .infinity, maxHeight: .infinity)
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(look.name).font(.title2.bold()).lineLimit(2).minimumScaleFactor(0.8)
                    Text(details).font(.footnote).foregroundStyle(.secondary)
                }
                Spacer()
                Button("Edit") { editing = .edit(look) }.font(.subheadline).underline().frame(minWidth: 44, minHeight: 44)
            }
            HStack(spacing: 8) {
                ForEach(Array(zip(look.pieces, on)), id: \.0) { original, id in thumb(original, id) }
            }
            HStack(spacing: 8) {
                if !swaps.isEmpty {
                    Button("Undo") { store.clearSwaps(look) }.buttonStyle(BigButton()).accessibilityLabel("Undo swap")
                    Button("Save") { editing = .new(name: look.name + " remix", pieces: on, from: look) }.buttonStyle(BigButton()).accessibilityLabel("Save as a new look")
                }
                Button(action: wear) { Text("Wear this").frame(maxWidth: .infinity) }.buttonStyle(BigButton(color: .go))
            }
        }
        .padding(.horizontal, 16).padding(.bottom, 10)
        .sheet(item: $swapping) { SwapSheet(look: look, original: $0.id) }
        .sheet(item: $editing) { mode in LookEditor(mode: mode) { new in if case .new = mode { store.clearSwaps(look); saved(new.id) } } }
    }

    private var details: String {
        var parts = [look.weather.title, look.occasion.title]
        if !look.lovedBy.isEmpty { parts.append(look.lovedBy.joined(separator: " and ") + " loves it") }
        if let last = store.lastWorn(look) { parts.append("Worn " + last.formatted(.dateTime.month().day())) }
        return parts.joined(separator: ", ")
    }

    private func picture(on: [String], swaps: [String: String]) -> some View {
        ZStack {
            if look.photos.isEmpty {
                PieceBoard(photos: on.map { store.piece($0)?.photo }).padding(.top, 50)
            } else {
                ClosetPhoto(name: look.photos[photo % look.photos.count]).accessibilityLabel(look.name)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .overlay(alignment: .topLeading) {
            Button { var l = look; l.favorite.toggle(); store.update(l) } label: {
                Image(systemName: look.favorite ? "heart.fill" : "heart").font(.title3).frame(width: 48, height: 48).background(Color.field, in: .circle)
            }.buttonStyle(.plain).accessibilityLabel(look.favorite ? "Remove from favorites" : "Add to favorites")
        }
        .overlay(alignment: .topTrailing) {
            if look.photos.count > 1 { Chip(title: "Photo \(photo % look.photos.count + 1) of \(look.photos.count)", on: false) { photo += 1 } }
        }
        .overlay(alignment: .bottomTrailing) {
            if !look.photos.isEmpty {
                VStack(spacing: 8) {
                    ForEach(look.pieces.filter { swaps[$0] != nil }.prefix(2), id: \.self) { original in
                        Button { swapping = Slot(id: original) } label: {
                            VStack(spacing: 4) {
                                ClosetPhoto(name: store.piece(swaps[original]!)?.photo).frame(height: 78)
                                Text("Instead of \(store.piece(original)?.name ?? "that")").font(.caption).lineLimit(2)
                            }.padding(6).frame(width: 112).background(.white, in: .rect(cornerRadius: 12))
                                .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(Color.swapped, lineWidth: 2) }
                        }.buttonStyle(.plain)
                    }
                }
            }
        }
    }

    private func thumb(_ original: String, _ id: String) -> some View {
        let piece = store.piece(id), ok = piece?.available ?? false
        return Button { swapping = Slot(id: original) } label: {
            ClosetPhoto(name: piece?.photo).padding(3).opacity(ok ? 1 : 0.35).frame(maxWidth: 88, minHeight: 72, maxHeight: 72)
                .frame(maxWidth: .infinity).background(.white)
                .overlay(alignment: .bottom) {
                    if !ok { Text(piece?.retired == true ? "Retired" : "In wash").font(.caption2.bold()).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: .infinity).background(Color.wash) }
                }
                .clipShape(.rect(cornerRadius: 12))
                .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(!ok ? Color.wash : id != original ? .swapped : Color(white: 0.87), lineWidth: ok && id == original ? 1 : 3) }
        }
        .buttonStyle(.plain).accessibilityLabel("Swap \(piece?.name ?? "missing piece")")
    }
}

/// A look without a photo of you: the pieces laid out together.
struct PieceBoard: View {
    let photos: [String?]
    var body: some View {
        let rows = stride(from: 0, to: photos.count, by: 2).map { Array(photos[$0..<min($0 + 2, photos.count)]) }
        VStack(spacing: 8) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                HStack(spacing: 8) { ForEach(Array(row.enumerated()), id: \.offset) { ClosetPhoto(name: $0.element).frame(maxWidth: .infinity, maxHeight: .infinity) } }
            }
        }
    }
}

struct SwapSheet: View {
    @Environment(ClosetStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let look: Look
    let original: String

    var body: some View {
        let current = store.swaps(for: look)[original] ?? original, piece = store.piece(current)
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 14) {
                        ClosetPhoto(name: piece?.photo).frame(width: 84, height: 84)
                        Button(piece?.inWash == true ? "It's clean again" : "In the wash") { store.setWash(current, piece?.inWash != true) }.buttonStyle(BigButton(color: .wash))
                    }
                    Text(piece?.available == true ? "Tap a piece to wear it instead" : "Not available. Pick another.").foregroundStyle(.secondary)
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 10, alignment: .top)], spacing: 14) {
                        ForEach(store.alternatives(for: original, in: look)) { alt in
                            Button { store.swap(original, for: alt.id, in: look); dismiss() } label: { PieceCard(piece: alt) }.buttonStyle(.plain)
                        }
                    }
                }.padding(16)
            }
            .navigationTitle(piece?.name ?? "Missing piece").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .topBarTrailing) { Button("Done") { dismiss() } } }
        }.presentationDetents([.large])
    }
}

struct LookEditor: View {
    enum Mode: Identifiable {
        case edit(Look), new(name: String, pieces: [String], from: Look?)
        var id: String { if case .edit(let l) = self { l.id } else { "new" } }
    }
    @Environment(ClosetStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var look: Look
    @State private var confirming = false
    private let isNew: Bool
    private let done: (Look) -> Void

    init(mode: Mode, done: @escaping (Look) -> Void = { _ in }) {
        switch mode {
        case .edit(let l): _look = State(initialValue: l); isNew = false
        case .new(let name, let pieces, let from):
            _look = State(initialValue: Look(name: name, pieces: pieces, weather: from?.weather ?? .mild, occasion: from?.occasion ?? .casual)); isNew = true
        }
        self.done = done
    }

    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $look.name, prompt: Text("Studio day"))
                Picker("Weather", selection: $look.weather) { ForEach(Weather.allCases) { Text($0.title).tag($0) } }
                Picker("Occasion", selection: $look.occasion) { ForEach(Occasion.allCases) { Text($0.title).tag($0) } }
                Section("Pieces") { ForEach(look.pieces, id: \.self) { Text(store.piece($0)?.name ?? "Missing piece") } }
                if !isNew { Button("Delete this look", role: .destructive) { confirming = true } }
            }
            .navigationTitle(isNew ? "New look" : "Edit look").navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { look.name = look.name.trimmingCharacters(in: .whitespaces); store.update(look); dismiss(); done(look) }
                        .disabled(look.name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .confirmationDialog("Delete \(look.name)?", isPresented: $confirming, titleVisibility: .visible) {
                Button("Delete look", role: .destructive) { store.delete(look); dismiss() }
            } message: { Text("The clothes stay in your closet.") }
        }
    }
}
