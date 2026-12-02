import asyncio
from typing import Dict, Any, List, Optional
import copy
import re

class MockAsyncCursor:
    """Async cursor simulator for pymongo AsyncCollection.find()."""
    def __init__(self, documents: List[Dict[str, Any]]):
        self.documents = copy.deepcopy(documents)
        self.index = 0
        self._skip_count = 0
        self._limit_count: Optional[int] = None

    def _effective_docs(self) -> List[Dict[str, Any]]:
        docs = self.documents[self._skip_count:] if self._skip_count > 0 else self.documents
        if self._limit_count is not None:
            docs = docs[:self._limit_count]
        return docs

    def sort(self, key_or_list, direction=None):
        if isinstance(key_or_list, str):
            reverse = (direction == -1)
            self.documents.sort(key=lambda x: x.get(key_or_list, 0) or 0, reverse=reverse)
        elif isinstance(key_or_list, list) and len(key_or_list) > 0:
            k, d = key_or_list[0]
            reverse = (d == -1)
            self.documents.sort(key=lambda x: x.get(k, 0) or 0, reverse=reverse)
        return self

    def skip(self, count: int):
        self._skip_count = max(0, count)
        return self

    def limit(self, count: int):
        self._limit_count = max(0, count)
        return self

    def __aiter__(self):
        self._iter_docs = self._effective_docs()
        self.index = 0
        return self

    async def __anext__(self):
        if self.index < len(self._iter_docs):
            doc = self._iter_docs[self.index]
            self.index += 1
            return doc
        raise StopAsyncIteration

    async def to_list(self, length: Optional[int] = None) -> List[Dict[str, Any]]:
        docs = self._effective_docs()
        if length is not None:
            return docs[:length]
        return docs

class InsertOneResult:
    def __init__(self, inserted_id):
        self.inserted_id = inserted_id

class UpdateResult:
    def __init__(self, matched_count: int, modified_count: int):
        self.matched_count = matched_count
        self.modified_count = modified_count

class DeleteResult:
    def __init__(self, deleted_count: int):
        self.deleted_count = deleted_count

class MockAsyncCollection:
    """In-memory collection that matches PyMongo AsyncCollection for resilient offline testing."""
    def __init__(self, name: str):
        self.name = name
        self.docs: List[Dict[str, Any]] = []

    def _matches(self, doc: Dict[str, Any], query: Dict[str, Any]) -> bool:
        if not query:
            return True
        for k, v in query.items():
            if k == "$and" and isinstance(v, list):
                if not all(self._matches(doc, subq) for subq in v):
                    return False
                continue
            if k == "$or" and isinstance(v, list):
                if not any(self._matches(doc, subq) for subq in v):
                    return False
                continue
            if isinstance(v, dict):
                doc_val = doc.get(k)
                if "$regex" in v:
                    flags = re.IGNORECASE if "i" in str(v.get("$options", "")) else 0
                    if not isinstance(doc_val, str) or not re.search(v["$regex"], doc_val, flags):
                        return False
                if "$in" in v and doc_val not in v["$in"]:
                    return False
                if "$gte" in v and not (doc_val is not None and doc_val >= v["$gte"]):
                    return False
                if "$lte" in v and not (doc_val is not None and doc_val <= v["$lte"]):
                    return False
                if "$gt" in v and not (doc_val is not None and doc_val > v["$gt"]):
                    return False
                if "$lt" in v and not (doc_val is not None and doc_val < v["$lt"]):
                    return False
                if "$ne" in v and doc_val == v["$ne"]:
                    return False
                continue
            if doc.get(k) != v:
                return False
        return True

    async def find_one(self, filter: Optional[Dict[str, Any]] = None, projection: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
        filter = filter or {}
        for d in self.docs:
            if self._matches(d, filter):
                return copy.deepcopy(d)
        return None

    def find(self, filter: Optional[Dict[str, Any]] = None, projection: Optional[Dict[str, Any]] = None) -> MockAsyncCursor:
        filter = filter or {}
        matched = [d for d in self.docs if self._matches(d, filter)]
        return MockAsyncCursor(matched)

    async def insert_one(self, document: Dict[str, Any]) -> InsertOneResult:
        doc = copy.deepcopy(document)
        if "_id" not in doc:
            import uuid
            doc["_id"] = str(uuid.uuid4())
        self.docs.append(doc)
        return InsertOneResult(doc["_id"])

    async def insert_many(self, documents: List[Dict[str, Any]]):
        ids = []
        for d in documents:
            res = await self.insert_one(d)
            ids.append(res.inserted_id)
        return ids

    async def update_one(self, filter: Dict[str, Any], update: Dict[str, Any], upsert: bool = False) -> UpdateResult:
        matched = 0
        modified = 0
        for i, d in enumerate(self.docs):
            if self._matches(d, filter):
                matched += 1
                if "$set" in update:
                    for k, v in update["$set"].items():
                        self.docs[i][k] = copy.deepcopy(v)
                    modified += 1
                if "$inc" in update:
                    for k, v in update["$inc"].items():
                        self.docs[i][k] = (self.docs[i].get(k, 0) or 0) + v
                    modified += 1
                return UpdateResult(matched, modified)
        if upsert:
            new_doc = copy.deepcopy(filter)
            if "$set" in update:
                new_doc.update(copy.deepcopy(update["$set"]))
            await self.insert_one(new_doc)
            return UpdateResult(0, 1)
        return UpdateResult(0, 0)

    async def delete_one(self, filter: Dict[str, Any]) -> DeleteResult:
        for i, d in enumerate(self.docs):
            if self._matches(d, filter):
                self.docs.pop(i)
                return DeleteResult(1)
        return DeleteResult(0)

    async def delete_many(self, filter: Dict[str, Any]) -> DeleteResult:
        before = len(self.docs)
        self.docs = [d for d in self.docs if not self._matches(d, filter)]
        return DeleteResult(before - len(self.docs))

    async def count_documents(self, filter: Optional[Dict[str, Any]] = None) -> int:
        filter = filter or {}
        return sum(1 for d in self.docs if self._matches(d, filter))

    async def create_index(self, keys, **kwargs):
        return "idx_created"
