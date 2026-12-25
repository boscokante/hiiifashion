import SwiftUI

@main
struct HiiiFashionApp: App {
    @State private var store = ClosetStore()

    var body: some Scene {
        WindowGroup {
            RootView().environment(store).tint(.black)
        }
    }
}

struct RootView: View {
    enum Tab { case today, closet, worn }
    @Environment(ClosetStore.self) private var store
    @State private var tab = Tab.today

    var body: some View {
        @Bindable var store = store
        TabView(selection: $tab) {
            TodayView().tabItem { Label("Today", systemImage: "figure.stand") }.tag(Tab.today)
            ClosetView().tabItem { Label("Closet", systemImage: "hanger") }.tag(Tab.closet)
            WornView().tabItem { Label("Worn", systemImage: "calendar") }.tag(Tab.worn)
        }
        .alert("Something went wrong", isPresented: .init(get: { store.saveError != nil }, set: { if !$0 { store.saveError = nil } })) {
            Button("OK") {}
        } message: { Text(store.saveError ?? "") }
    }
}

extension Color {
    static let go = Color(red: 0.6, green: 1, blue: 0.41)
    static let swapped = Color(red: 0.64, green: 0.3, blue: 1)
    static let wash = Color(red: 1, green: 0.3, blue: 0.09)
    static let field = Color(white: 0.95)
}

struct Chip: View {
    let title: String
    let on: Bool
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title).font(.subheadline.weight(on ? .semibold : .regular)).lineLimit(1).fixedSize()
                .padding(.horizontal, 15).frame(minHeight: 44)
                .background(on ? Color.black : .field, in: .capsule).foregroundStyle(on ? .white : .black)
        }
        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }
}

struct BigButton: ButtonStyle {
    var color = Color.field
    var ink = Color.black
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.font(.headline).padding(.horizontal, 18).padding(.vertical, 8).frame(minHeight: 50)
            .background(color, in: .capsule).foregroundStyle(ink).opacity(configuration.isPressed ? 0.6 : 1)
    }
}

/// A piece with its photo, full name and status.
struct PieceCard: View {
    let piece: Piece
    var selected = false
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Color.white.aspectRatio(1, contentMode: .fit).overlay { ClosetPhoto(name: piece.photo).padding(6) }
                .clipShape(.rect(cornerRadius: 12))
                .overlay { RoundedRectangle(cornerRadius: 12).strokeBorder(selected ? Color.swapped : Color(white: 0.87), lineWidth: selected ? 4 : 1) }
                .overlay(alignment: .topLeading) {
                    if !piece.available {
                        Text(piece.retired ? "Retired" : "In the wash").font(.caption.bold()).padding(.horizontal, 8).padding(.vertical, 4)
                            .background(piece.retired ? Color.black : .wash, in: .capsule).foregroundStyle(piece.retired ? .white : .black).padding(6)
                    }
                }
            Text(piece.name).font(.subheadline).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        }
        .contentShape(.rect).accessibilityElement(children: .combine)
    }
}
