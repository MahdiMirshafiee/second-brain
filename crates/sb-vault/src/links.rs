// SPDX-License-Identifier: GPL-3.0-or-later
use std::collections::HashMap;

use pulldown_cmark::{Event, LinkType, Options, Parser, Tag};

use crate::{LinkGraph, NotePath, Vault, VaultError, WikiLink};

impl Vault {
    /// Rebuild on request so external edits and changes in title uniqueness are visible.
    pub fn link_graph(&self) -> Result<LinkGraph, VaultError> {
        let nodes = self.list_notes()?;
        let mut titles: HashMap<&str, Vec<NotePath>> = HashMap::new();
        for path in &nodes {
            if let Some(filename) = path.as_str().rsplit('/').next() {
                titles
                    .entry(filename.strip_suffix(".md").unwrap_or(filename))
                    .or_default()
                    .push(path.clone());
            }
        }

        let mut links = Vec::new();
        for source in &nodes {
            let note = self.read_note(source)?;
            let body = note.parts()?.body;
            for event in Parser::new_ext(body, Options::ENABLE_WIKILINKS) {
                if let Event::Start(Tag::Link {
                    link_type: LinkType::WikiLink { .. },
                    dest_url,
                    ..
                }) = event
                {
                    let title = dest_url.split('#').next().unwrap_or_default().trim();
                    if !title.is_empty() {
                        links.push(resolve(source.clone(), title, &nodes, &titles));
                    }
                }
            }
        }
        Ok(LinkGraph { nodes, links })
    }
}

fn resolve(
    source: NotePath,
    title: &str,
    nodes: &[NotePath],
    titles: &HashMap<&str, Vec<NotePath>>,
) -> WikiLink {
    // Explicit paths only match listed notes. Never open a path supplied by prose.
    if title.contains('/') || title.ends_with(".md") {
        let path = format!("{}.md", title.strip_suffix(".md").unwrap_or(title));
        if let Ok(index) = nodes.binary_search_by(|node| node.as_str().cmp(&path)) {
            return WikiLink::Resolved {
                source,
                target: nodes[index].clone(),
            };
        }
    } else if let Some(candidates) = titles.get(title) {
        if let [target] = candidates.as_slice() {
            return WikiLink::Resolved {
                source,
                target: target.clone(),
            };
        }
        return WikiLink::Ambiguous {
            source,
            title: title.into(),
            candidates: candidates.clone(),
        };
    }
    WikiLink::Missing {
        source,
        title: title.into(),
    }
}
