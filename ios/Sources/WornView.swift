import SwiftUI

struct WornView: View {
    @Environment(ClosetStore.self) private var store

    var body: some View {
        NavigationStack {
            List {
                ForEach(store.wears) { WearRow(wear: $0) }
                    .onDelete { rows in let all = store.wears; for i in rows { store.delete(all[i]) } }
            }
            .listStyle(.plain).navigationTitle("Worn").scrollDismissesKeyboard(.interactively)
            .overlay { if store.wears.isEmpty { ContentUnavailableView("Nothing logged yet", systemImage: "calendar", description: Text("Tap Wear this on a look and it shows up here.")) } }
        }
    }
}

struct WearRow: View {
    @Environment(ClosetStore.self) private var store
    let wear: Wear
    @State private var note = ""
    @FocusState private var typing: Bool

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            ClosetPhoto(name: store.look(wear.lookID)?.photos.first ?? wear.pieces.first.flatMap(store.piece)?.photo).frame(width: 84, height: 150)
            VStack(alignment: .leading, spacing: 6) {
                Text(wear.date.formatted(.dateTime.weekday().month().day())).font(.subheadline).foregroundStyle(.secondary)
                Text(wear.name).font(.headline)
                Text(wear.pieces.map { store.piece($0)?.name ?? "Removed piece" }.joined(separator: ", ")).font(.footnote).foregroundStyle(.secondary)
                ViewThatFits(in: .horizontal) { HStack { verdicts }; VStack(alignment: .leading) { verdicts } }
                TextField("Add a note", text: $note).focused($typing).submitLabel(.done).frame(minHeight: 40)
                    .onChange(of: typing) { _, now in if !now && note != wear.note { var w = wear; w.note = note; store.update(w) } }
            }
        }
        .padding(.vertical, 6).onAppear { note = wear.note }
    }

    @ViewBuilder private var verdicts: some View {
        Chip(title: "Wear again", on: wear.verdict == .again) { set(.again) }
        Chip(title: "Change it", on: wear.verdict == .change) { set(.change) }
    }
    private func set(_ v: Wear.Verdict) { var w = wear; w.verdict = w.verdict == v ? nil : v; store.update(w) }
}
