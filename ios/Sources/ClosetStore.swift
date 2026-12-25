import SwiftUI

/// The whole closet, kept in one JSON file plus a photo folder on the phone.
@MainActor @Observable
final class ClosetStore {
    private(set) var closet = Closet()
    var saveError: String?

    let folder: URL
    private var file: URL { folder.appending(path: "closet.json") }
    var photoFolder: URL { folder.appending(path: "photos") }
    private let now: () -> Date
    private var loadFailed = false

    init(folder: URL = .applicationSupportDirectory.appending(path: "Closet"),
         starter: URL? = Bundle.main.url(forResource: "Starter", withExtension: nil),
         now: @escaping () -> Date = { .now }) {
        self.folder = folder
        self.now = now
        load(starter: starter)
    }

    // MARK: Saving

    private func load(starter: URL?) {
        let fm = FileManager.default
        do {
            if !fm.fileExists(atPath: file.path) {
                try fm.createDirectory(at: folder, withIntermediateDirectories: true)
                if let starter {
                    // closet.json goes last, so an interrupted first launch starts over.
                    try? fm.removeItem(at: photoFolder)
                    try fm.copyItem(at: starter.appending(path: "photos"), to: photoFolder)
                    try fm.copyItem(at: starter.appending(path: "closet.json"), to: file)
                } else {
                    try fm.createDirectory(at: photoFolder, withIntermediateDirectories: true)
                    return
                }
            }
            closet = try JSONDecoder().decode(Closet.self, from: Data(contentsOf: file))
        } catch {
            // Never overwrite a closet that couldn't be read.
            loadFailed = true
            saveError = "Your closet couldn't be opened, so changes won't be saved. \(error.localizedDescription)"
        }
    }

    private func save() {
        guard !loadFailed else { return }
        do { try JSONEncoder().encode(closet).write(to: file, options: .atomic) }
        catch { saveError = "That change didn't save. \(error.localizedDescription)" }
    }

    private func change(_ edit: (inout Closet) -> Void) { edit(&closet); save() }

    // MARK: Reading

    func piece(_ id: String) -> Piece? { closet.pieces.first { $0.id == id } }
    func look(_ id: String) -> Look? { closet.looks.first { $0.id == id } }
    func photoURL(_ name: String) -> URL { photoFolder.appending(path: name) }
    func looks(using id: String) -> [Look] { closet.looks.filter { $0.pieces.contains(id) } }
    var wears: [Wear] { closet.wears.sorted { $0.date > $1.date } }
    func lastWorn(_ look: Look) -> Date? { closet.wears.filter { $0.lookID == look.id }.map(\.date).max() }

    func swaps(for look: Look) -> [String: String] {
        guard let day = closet.swapDay, Calendar.current.isDate(day, inSameDayAs: now()) else { return [:] }
        return closet.swaps?[look.id] ?? [:]
    }

    /// The pieces to put on today, with swaps applied.
    func wearing(_ look: Look) -> [String] {
        let swaps = swaps(for: look)
        return look.pieces.map { swaps[$0] ?? $0 }
    }

    func missing(_ look: Look) -> [String] { wearing(look).filter { !(piece($0)?.available ?? false) } }

    /// Looks for the filter: least recently worn first, then the ones someone else loves too.
    func looks(matching filter: LookFilter) -> (ready: [Look], waiting: [Look]) {
        let fits = closet.looks.filter {
            (!filter.favoritesOnly || $0.favorite) && (filter.weather == nil || $0.weather == filter.weather)
                && (filter.occasion == nil || $0.occasion == filter.occasion)
        }
        let sorted = fits.enumerated().sorted { a, b in
            let (x, y) = (lastWorn(a.element) ?? .distantPast, lastWorn(b.element) ?? .distantPast)
            if x != y { return x < y }
            let (p, q) = (!a.element.lovedBy.isEmpty, !b.element.lovedBy.isEmpty)
            return p == q ? a.offset < b.offset : p
        }.map(\.element)
        return (sorted.filter { missing($0).isEmpty }, sorted.filter { !missing($0).isEmpty })
    }

    /// Clean pieces in the same category, best matches for the rest of the look first.
    func alternatives(for original: String, in look: Look) -> [Piece] {
        let on = Set(wearing(look)), rest = on.subtracting([swaps(for: look)[original] ?? original])
        guard let category = (piece(original) ?? piece(swaps(for: look)[original] ?? ""))?.category else { return [] }
        func score(_ id: String) -> Int {
            var total = 0
            for l in closet.looks where l.pieces.contains(id) {
                total += (l.favorite ? 2 : 1) * rest.intersection(l.pieces).count
            }
            return total
        }
        let options = closet.pieces.filter { $0.category == category && $0.available && !on.contains($0.id) }
        let scored = options.enumerated().map { (order: $0.offset, piece: $0.element, score: score($0.element.id)) }
        return scored.sorted { $0.score != $1.score ? $0.score > $1.score : $0.order < $1.order }.map { $0.piece }
    }

    // MARK: Changing

    func swap(_ original: String, for replacement: String, in look: Look) {
        var mine = swaps(for: look)
        mine[original] = replacement == original ? nil : replacement
        setSwaps(mine, for: look)
    }

    func clearSwaps(_ look: Look) { setSwaps([:], for: look) }

    private func setSwaps(_ mine: [String: String], for look: Look) {
        let today = now()
        change {
            if let day = $0.swapDay, !Calendar.current.isDate(day, inSameDayAs: today) { $0.swaps = nil }
            $0.swapDay = today
            var all = $0.swaps ?? [:]
            all[look.id] = mine.isEmpty ? nil : mine
            $0.swaps = all
        }
    }

    func update(_ piece: Piece) {
        change { c in if let i = c.pieces.firstIndex(where: { $0.id == piece.id }) { c.pieces[i] = piece } else { c.pieces.insert(piece, at: 0) } }
    }

    func update(_ look: Look) {
        change { c in if let i = c.looks.firstIndex(where: { $0.id == look.id }) { c.looks[i] = look } else { c.looks.insert(look, at: 0) } }
    }

    func delete(_ look: Look) { change { $0.looks.removeAll { $0.id == look.id } } }

    func setWash(_ id: String, _ dirty: Bool) {
        guard var p = piece(id) else { return }
        p.inWash = dirty
        update(p)
    }

    func everythingClean() { change { for i in $0.pieces.indices { $0.pieces[i].inWash = false } } }

    @discardableResult func wear(_ look: Look) -> Wear {
        let wear = Wear(date: now(), look: look, pieces: wearing(look))
        change { $0.wears.append(wear) }
        return wear
    }

    func update(_ wear: Wear) { change { c in if let i = c.wears.firstIndex(where: { $0.id == wear.id }) { c.wears[i] = wear } } }
    func delete(_ wear: Wear) { change { $0.wears.removeAll { $0.id == wear.id } } }

    /// Saves a photo and returns its file name.
    func addPhoto(_ image: UIImage) throws -> String {
        guard let data = image.jpegData(compressionQuality: 0.86) else { throw CocoaError(.fileWriteUnknown) }
        let name = UUID().uuidString + ".jpg"
        try data.write(to: photoURL(name), options: .atomic)
        return name
    }
}
